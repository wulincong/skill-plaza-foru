#!/usr/bin/env node
// 构建业务镜像：在已登记的 Pi 镜像上加入报告生成所需的 Python、中文字体、Chromium 与固定版本的技能文件。
// 构建上下文只装入 git 已跟踪且列明的文件和几份沙箱侧文件，构建前扫描凭据样式内容；
// 构建后把镜像 ID、父镜像、系统包与 Python 包版本写入 sandbox-v2/wechat-image.lock.json。

import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadImageLock, parseImageLock, verifyImage } from '../src/sandbox.ts'

const here = dirname(fileURLToPath(import.meta.url))
const sandboxRoot = join(here, '..')
const repository = join(sandboxRoot, '..')
const imageName = process.env.PLAZA_SANDBOX_WECHAT_IMAGE || 'plaza-sandbox-wechat'
const ENTRYPOINT = ['/usr/bin/tini', '-g', '--', '/usr/local/sbin/plaza-sandbox-task']

/* 只取 git 已跟踪的文件：被忽略的配置、密钥与虚拟环境不会进入上下文 */
const TRACKED = [
  '.agents/skills/wechat-report',
  '.agents/skills/talent-data-query',
  'scripts/talent-data',
  'scripts/talent-data-query.mjs',
  'scripts/mysql-config.mjs',
  'scripts/mysql-client.mjs',
  'scripts/report-request.mjs',
  'scripts/report_request.py',
  'scripts/data',
  'web/server/pi/report-workflow.js',
  'web/server/pi/reportWorkflowPolicy.mjs',
  'web/server/pi/reportWorkflowContext.mjs',
  'web/server/pi/tool-purpose.js',
]
const SKIP = [
  // 测试、示例数据、公众号配置示例、编辑服务与发布说明不参与报告生成
  /^\.agents\/skills\/wechat-report\/(?:example\/|report_data_robot\.json$|\.gitignore$|assets\/mp_config\.example\.json$|references\/chart-examples\/|references\/wechat-publishing\.md$|scripts\/(?:test_|edit_server\.py$))/,
  // 查询入口换成沙箱版；原生取数工具不属于本技能
  /^\.agents\/skills\/talent-data-query\/scripts\/(?:query\.mjs|pi-tools\.mjs)$/,
  /\.test\.mjs$/,
]
const RUNTIME = [
  ['provider-gateway.js', 'sandbox/provider-gateway.js'],
  ['context-policy.mjs', 'sandbox/context-policy.mjs'],
  ['wechat-instructions.md', 'sandbox/wechat-instructions.md'],
]
const SECRET_PATTERNS = [
  ['api-key', /\bsk-[A-Za-z0-9_-]{16,}/],
  ['assigned-secret', /(?:password|passwd|secret|api[_-]?key|access[_-]?token|credential)["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i],
]

const git = (...args) => execFileSync('git', args, { cwd: repository, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

export async function buildWechatImage() {
  const pi = await loadImageLock()
  const baseTag = pi.tag
  const [registered] = JSON.parse(execFileSync('docker', ['image', 'inspect', baseTag], { encoding: 'utf8' }))
  if (registered.Id !== pi.id) throw new Error(`Pi 镜像 ${baseTag} 的 ID 与登记不符：${registered.Id}，登记为 ${pi.id}`)

  const context = mkdtempSync(join(tmpdir(), 'plaza-wechat-image-'))
  try {
    const files = git('ls-files', '-z', '--', ...TRACKED).split('\0').filter(Boolean).filter((file) => !SKIP.some((pattern) => pattern.test(file)))
    for (const file of files) copy(join(repository, file), join(context, 'repo', file))
    for (const [name, target] of RUNTIME) copy(join(sandboxRoot, 'runtime', name), join(context, 'repo', target))
    copy(join(sandboxRoot, 'runtime', 'talent-query-gateway.mjs'), join(context, 'talent-query-gateway.mjs'))
    copy(join(here, 'task-entrypoint.sh'), join(context, 'task-entrypoint.sh'))
    copy(join(here, 'requirements.lock'), join(context, 'requirements.lock'))
    copy(join(here, 'report-fonts.conf'), join(context, 'report-fonts.conf'))
    copy(join(here, 'Dockerfile'), join(context, 'Dockerfile'))
    scan(context)
    checkReferences(join(context, 'repo'))

    const commit = git('rev-parse', 'HEAD').trim()
    const tag = `${imageName}:${pi.piVersion}`
    execFileSync('docker', [
      'build', '--pull=false',
      '--label', `plaza.sandbox.pi.version=${pi.piVersion}`,
      '--label', `plaza.sandbox.base.digest=${pi.baseDigest}`,
      '--label', `plaza.sandbox.parent.id=${pi.id}`,
      '--label', `plaza.sandbox.source.commit=${commit}`,
      '--tag', tag, context,
    ], { stdio: 'inherit' })

    const [image] = JSON.parse(execFileSync('docker', ['image', 'inspect', tag], { encoding: 'utf8' }))
    if (image.Config.User !== pi.user) throw new Error(`镜像运行用户为 ${image.Config.User}，应为 ${pi.user}`)
    if (JSON.stringify(image.Config.Entrypoint ?? []) !== JSON.stringify(ENTRYPOINT)) throw new Error(`镜像入口不是 ${ENTRYPOINT.join(' ')}`)
    if (image.RootFS.Layers.slice(0, pi.layers.length).some((layer, index) => layer !== pi.layers[index])) throw new Error('业务镜像没有完整保留已登记的 Pi 镜像层')
    const lock = parseImageLock({
      name: imageName,
      tag,
      id: image.Id,
      repoDigest: image.RepoDigests.find((entry) => entry.startsWith(`${imageName}@sha256:`))?.split('@')[1] ?? null,
      piVersion: pi.piVersion,
      piIntegrity: pi.piIntegrity,
      nodeVersion: pi.nodeVersion,
      baseReference: pi.baseReference,
      baseDigest: pi.baseDigest,
      user: image.Config.User,
      entrypoint: image.Config.Entrypoint,
      layers: image.RootFS.Layers,
    })
    const problems = verifyImage(image, lock, 'amd64')
    if (problems.length) throw new Error(`镜像与登记不符：${problems.join('；')}`)

    const packages = inContainer(image.Id, 'dpkg-query -W -f=\'${Package}=${Version}\\n\' chromium fonts-noto-cjk fontconfig python3 | sort')
    const pythonPackages = inContainer(image.Id, '/opt/plaza/.agents/skills/wechat-report/.venv/bin/python -m pip freeze --disable-pip-version-check | sort')
    writeFileSync(join(sandboxRoot, 'wechat-image.lock.json'), `${JSON.stringify({
      ...lock,
      profile: 'wechat-report',
      parent: { id: pi.id, layers: pi.layers.length },
      source: { commit, files: files.length + RUNTIME.length },
      packages: Object.fromEntries(packages.map((line) => line.split('='))),
      pythonPackages: Object.fromEntries(pythonPackages.map((line) => line.split('=='))),
    }, null, 2)}\n`)
    console.log(`已写入 sandbox-v2/wechat-image.lock.json：${tag}，镜像 ${image.Id}，父镜像 ${pi.id.slice(7, 19)}…，${files.length + RUNTIME.length} 个源文件`)
  } finally {
    rmSync(context, { recursive: true, force: true })
  }
}

function copy(from, to) {
  mkdirSync(dirname(to), { recursive: true })
  cpSync(from, to)
}

/* 镜像里的脚本按仓库原有的相对位置互相引用；相对导入或随包读取的数据文件缺了，技能会在沙箱里加载失败 */
function checkReferences(root) {
  const missing = []
  const walk = (folder) => {
    for (const name of readdirSync(folder)) {
      const file = join(folder, name)
      if (statSync(file).isDirectory()) {
        walk(file)
        continue
      }
      if (!/\.(?:mjs|js|py)$/.test(name)) continue
      const text = readFileSync(file, 'utf8')
      // [相对文件所在目录向上几级, 目标]
      const targets = [
        ...[...text.matchAll(/(?:from|import)\s*\(?(?:\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((match) => [0, match[1]]),
        ...[...text.matchAll(/readFileSync\(new URL\('([^']+)',\s*import\.meta\.url\)/g)].map((match) => [0, match[1]]),
        ...[...text.matchAll(/Path\(__file__\)\.parent\s*\/\s*'([^']+)'/g)].map((match) => [0, match[1]]),
        // Path(__file__).resolve().parents[N] 是从文件所在目录再向上 N 级
        ...[...text.matchAll(/Path\(__file__\)\.resolve\(\)\.parents\[(\d+)\]\s*\/\s*'([^']+)'/g)].map((match) => [Number(match[1]), match[2]]),
      ]
      for (const [up, target] of targets) {
        let base = dirname(file)
        for (let level = 0; level < up; level++) base = dirname(base)
        if (!existsSync(join(base, target))) missing.push(`${relative(root, file)} → ${target}`)
      }
    }
  }
  walk(root)
  if (missing.length) throw new Error(`镜像里缺少脚本引用的文件：\n${missing.join('\n')}`)
}

/* 上下文里不应出现任何凭据；只报告文件名与命中的样式名 */
function scan(target) {
  if (!statSync(target).isDirectory()) {
    const text = readFileSync(target)
    if (text.subarray(0, 4096).includes(0) || text.length > 8 * 1024 * 1024) return
    for (const [label, pattern] of SECRET_PATTERNS) {
      if (pattern.test(text.toString('utf8'))) throw new Error(`构建上下文里有疑似凭据的内容：${basename(target)}（${label}）`)
    }
    return
  }
  for (const name of readdirSync(target)) scan(join(target, name))
}

function inContainer(imageId, script) {
  return execFileSync('docker', ['run', '--rm', '--pull=never', '--runtime=runsc', '--network=none', '--read-only', '--user', '0', '--entrypoint', 'sh', imageId, '-c', script], { encoding: 'utf8' })
    .split('\n').map((line) => line.trim()).filter(Boolean)
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  buildWechatImage().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}

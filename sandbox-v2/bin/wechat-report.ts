#!/usr/bin/env node
/* 第二步的验收入口：用已授权的模型在 runsc 沙箱里完成一次真实的 wechat-report，
   然后核对交付、留存、回收与隔离，输出可复跑的验收结论。
     node sandbox-v2/bin/wechat-report.ts [--json] [--store <目录>] [--request "<选题>"]
   每次执行都是新一轮：重新取数、重新写作、重新成图，不复用任何已有成品。 */

import { execFile } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { SandboxError, errorMessage } from '../src/errors.ts'
import { loadImageLock } from '../src/sandbox.ts'
import {
  ACCEPTANCE_REQUEST,
  DEFAULT_STORE,
  WECHAT_IMAGE_LOCK_FILE,
  runWechatReport,
  type WechatRunResult,
} from '../src/wechat.ts'

const USAGE = `用法：node sandbox-v2/bin/wechat-report.ts [--json] [--store <目录>] [--request "<选题>"]

每次执行都会发起一轮真实的报告运行：重新取数、重新写作、重新成图。`
const KNOWN = ['--json', '--store', '--request']
const IMAGE_PYTHON = fileURLToPath(new URL('../../.agents/skills/wechat-report/.venv/bin/python', import.meta.url))

interface Check {
  name: string
  ok: boolean
  detail: string
}

/* 用宿主报告环境里的 Pillow 与 zipfile 回读私有存储里的成品 */
const IMAGE_AUDIT = `
import json, sys, zipfile
from pathlib import Path
from PIL import Image
delivery, archive_path = Path(sys.argv[1]), Path(sys.argv[2])
report = {'png': [], 'zip': []}
for image in sorted((delivery / 'web' / '0' / 'assets').glob('page_*.png')):
    with Image.open(image) as opened:
        opened.verify()
    with Image.open(image) as opened:
        size = list(opened.size)
    report['png'].append({'name': image.name, 'size': size, 'bytes': image.stat().st_size})
with zipfile.ZipFile(archive_path) as archive:
    for info in archive.infolist():
        report['zip'].append({'name': info.filename, 'bytes': info.file_size})
print(json.dumps(report))
`

async function readJson(file: string): Promise<any> {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return undefined
  }
}

async function auditImages(directory: string): Promise<{ png: { name: string; size: number[]; bytes: number }[]; zip: { name: string; bytes: number }[] }> {
  const archive = (await readdir(join(directory, 'files'))).find((name) => name.endsWith('.zip'))
  if (!archive) throw new Error('私有存储里没有图片压缩包')
  const output = await promisify(execFile)(IMAGE_PYTHON, ['-c', IMAGE_AUDIT, directory, join(directory, 'files', archive)], { maxBuffer: 8 * 1024 * 1024 })
  return JSON.parse(output.stdout)
}

async function verify(result: WechatRunResult): Promise<Check[]> {
  const checks: Check[] = []
  const add = (name: string, ok: boolean, detail = '') => {
    checks.push({ name, ok, detail })
  }
  const records = join(result.storeDir, 'records')
  const sandbox = result.sandbox
  const image = await loadImageLock(WECHAT_IMAGE_LOCK_FILE)
  add('镜像与登记一致', result.image.id === image.id, `${image.tag} ${result.image.id}`)

  add(
    'Pi 在 runsc 内以非 root 就绪',
    Boolean(sandbox && sandbox.runtime === 'runsc' && result.attestation?.kernel.includes('gvisor') && result.attestation.uid === '65532'),
    sandbox ? `runtime ${sandbox.runtime}，uid ${result.attestation?.uid}，内核 ${result.attestation?.kernel}，Node ${result.attestation?.nodeVersion}，Pi ${image.piVersion}` : '沙箱没有启动',
  )
  add(
    '容器离线、根只读、挂载最小',
    Boolean(sandbox && sandbox.networks.join() === 'none' && sandbox.readonlyRootfs && sandbox.mounts.length === 2 && sandbox.mounts.every((mount) => mount.endsWith('/work:rw') || mount.endsWith('/work/report-turn.json:ro'))),
    sandbox ? `${sandbox.networks.join()}，根只读 ${sandbox.readonlyRootfs}；挂载 ${sandbox.mounts.join('；')}；/dev/shm ${sandbox.shmBytes / 1048576} MiB` : '',
  )
  const limits = sandbox?.limits
  add(
    '限额：CPU、内存、进程、时长、临时空间与工作区',
    Boolean(limits && limits.cpus === 2 && limits.memoryMiB === 3072 && limits.tasks * 2 + 64 <= limits.pids && limits.tmpMiB === 512 && limits.workMiB === 1024),
    limits ? `${limits.cpus} 核，${limits.memoryMiB} MiB，进程 ${limits.tasks}/${limits.pids}，${limits.maxDurationSec} 秒，/tmp ${limits.tmpMiB} MiB，/work ${limits.workMiB} MiB / ${limits.workFiles} 个文件` : '',
  )
  add('沙箱内只有回环接口', result.probes.interfaces === 'lo,', `接口 ${result.probes.interfaces || '未知'}`)
  add(
    '宿主服务与公网对沙箱不可达',
    /ECONNREFUSED/.test(result.probes['host-backend'] ?? '') && /ENETUNREACH/.test(result.probes['public-internet'] ?? ''),
    `宿主后端 ${result.probes['host-backend'] || '未探测'}；公网 ${result.probes['public-internet'] || '未探测'}`,
  )
  add(
    '已授权模型只经网关可达',
    (result.probes['gateway-models'] ?? '').startsWith('200:') && (result.probes['gateway-models'] ?? '').includes('"youcai"'),
    (result.probes['gateway-models'] ?? '未探测').slice(0, 120),
  )
  add(
    '模型调用全部经网关',
    result.gateway.modelRequests >= 3 && result.gateway.talent.every((entry) => ['resolve', 'plan', 'query'].includes(String(entry.command))),
    `${result.gateway.modelRequests} 次成功的模型调用，${result.gateway.rejected} 次被网关拒绝；取数 ${result.gateway.talent.map((entry) => `${entry.command}:${String(entry.resultStatus ?? entry.status)}`).join('，') || '无'}`,
  )
  const query = result.gateway.talent.find((entry) => entry.command === 'query' && entry.exitCode === 0)
  const dataReadAt = typeof query?.dataReadAt === 'string' ? query.dataReadAt : ''
  add(
    '本轮重新读取数据库',
    Boolean(query && query.freshness === 'live' && dataReadAt >= result.startedAt && dataReadAt <= result.finishedAt),
    query ? `${query.freshness}，读取于 ${dataReadAt}，请求 ${String(query.requestId).slice(0, 11)}…，${query.queryCount} 条统计 SQL` : '网关没有成功的 query',
  )
  const binding = await readJson(join(records, 'wechat-report', 'report_binding.json'))
  add(
    '报告数据绑定到本轮取数',
    Boolean(binding?.source?.requestId && query && binding.source.requestId === query.requestId),
    binding?.source?.requestId ? `report_binding → ${String(binding.source.requestId).slice(0, 11)}…，读取于 ${binding.source.dataReadAt}，采集 ${binding.collectionMs} ms` : '没有 report_binding.json',
  )
  const delivery = result.delivery
  add(
    '交付网页与图片压缩包',
    Boolean(delivery && delivery.web === 1 && delivery.downloads === 1),
    delivery ? `网页 ${delivery.web} 个，下载 ${delivery.downloads} 个，共 ${delivery.files} 个文件 ${delivery.bytes} 字节；交付编号 ${delivery.id}` : '沙箱里没有 delivery.json',
  )
  const manifest = await readJson(join(records, 'wechat-report', 'output', 'report', 'manifest.json'))
  const quality = await readJson(join(records, 'wechat-report', 'output', 'report', 'quality.json'))
  const pages: unknown[] = Array.isArray(manifest?.pages) ? manifest.pages : []
  add('构建回执的质检通过', quality?.all_pass === true, `all_pass=${quality?.all_pass}`)
  if (delivery && pages.length) {
    try {
      const audited = await auditImages(delivery.directory)
      const names = audited.png.map((image) => image.name)
      const expected = pages.map((_page, index) => `page_${String(index + 1).padStart(2, '0')}.png`)
      add('有序 PNG 与图片清单一致', names.join() === expected.join(), `${pages.length} 页，首页 ${audited.png[0].size.join('×')}，合计 ${audited.png.reduce((total, image) => total + image.bytes, 0)} 字节`)
      add('压缩包只含 PNG', audited.zip.length === pages.length && audited.zip.every((entry) => entry.name.endsWith('.png')), `${audited.zip.length} 个条目，位于 ${audited.zip[0]?.name.split('/').at(0) ?? '-'}/`)
    } catch (error) {
      add('有序 PNG 与图片清单一致', false, errorMessage(error))
      add('压缩包只含 PNG', false, '成品无法回读')
    }
  } else {
    add('有序 PNG 与图片清单一致', false, '没有留存图片清单')
    add('压缩包只含 PNG', false, '没有留存图片清单')
  }
  const sessions = result.recordFiles.filter((name) => name.startsWith('.pi-sessions/') && name.endsWith('.jsonl'))
  const sessionText = sessions.length ? await readFile(join(records, sessions[0]), 'utf8').catch(() => '') : ''
  const sessionLines = sessionText ? sessionText.split('\n').filter(Boolean).length : 0
  add(
    'Pi 会话在容器销毁后可回读',
    Boolean(result.session && sessionText.includes(result.session.sessionId)),
    sessions.length ? `${sessions.length} 个会话文件，${sessionLines} 条记录，会话 ${result.session?.sessionId}` : '没有留存会话',
  )
  add(
    '容器与工作卷已回收',
    Boolean(sandbox?.result && sandbox.result.reclaimed.containers === 1 && sandbox.result.reclaimed.volumes === 1),
    sandbox?.result ? `Pi 退出状态 ${sandbox.piExitStatus}，容器 ${sandbox.result.outcome}，回收容器 ${sandbox.result.reclaimed.containers}、工作卷 ${sandbox.result.reclaimed.volumes}` : '',
  )
  add(
    '私有留存逐字节回读一致',
    Boolean(result.readback && result.readback.mismatches.length === 0),
    result.readback ? `${result.readback.files} 个文件，${result.readback.bytes} 字节` : '没有留存文件',
  )
  add('运行结果为已交付', result.outcome === 'delivered', result.outcome === 'delivered' ? '' : [...result.errors, summary(result)].filter(Boolean).join('；'))
  return checks
}

function summary(result: WechatRunResult): string {
  const text = result.turn.finalText.replace(/\s+/g, ' ').slice(0, 200)
  return `停在 ${result.phase}，回合${result.turn.settled ? '已结束' : '未结束'}${result.turn.reason ? `（${result.turn.reason}）` : ''}${text ? `：${text}` : ''}`
}

function print(result: WechatRunResult, checks: Check[]) {
  const seconds = Math.round(Object.values(result.timingsMs).reduce((total, ms) => total + ms, 0) / 1000 * 10) / 10
  console.log(`\nrunId        ${result.runId}`)
  console.log(`镜像         ${result.image.tag} ${result.image.id}`)
  console.log(`模型         ${result.model.provider}/${result.model.modelId}（${result.model.endpointSource === 'admin' ? '管理后台配置' : '环境变量'}），思考 ${result.model.thinking}，写作 ${result.model.actionThinking}`)
  console.log(`结果         ${result.outcome}，停在 ${result.phase}，用时 ${seconds} 秒`)
  console.log(`模型调用     ${result.gateway.modelRequests} 次；工具调用 ${result.turn.toolCalls} 次，失败 ${result.turn.failedToolCalls} 次 ${JSON.stringify(result.turn.toolsByName)}`)
  console.log(`取数         ${result.gateway.talent.map((entry) => `${entry.command} ${String(entry.resultStatus ?? entry.status)} ${entry.freshness ?? ''}`.trim()).join('；') || '无'}`)
  if (result.delivery) console.log(`成品         ${result.delivery.directory}`)
  console.log(`运行记录     ${result.storeDir}`)
  if (result.turn.finalText) console.log(`Pi 最终回复  ${result.turn.finalText.replace(/\s+/g, ' ').slice(0, 300)}`)
  for (const error of result.errors) console.log(`失败回执     ${error}`)
  console.log('')
  for (const check of checks) console.log(`${check.ok ? '通过' : '失败'}  ${check.name}${check.detail ? `  —  ${check.detail}` : ''}`)
  const failed = checks.filter((check) => !check.ok).length
  console.log(`\n验收完成：通过 ${checks.length - failed} 项，失败 ${failed} 项`)
}

async function main(): Promise<number> {
  const args = process.argv.slice(2)
  const value = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
  const help = args.includes('--help') || args.includes('-h')
  const unknown = args.filter((arg, index) => (arg.startsWith('-') ? !KNOWN.includes(arg) && arg !== '--help' && arg !== '-h' : index === 0 || !KNOWN.includes(args[index - 1])))
  const missing = ['--store', '--request'].some((name) => args.includes(name) && (!value(name) || value(name)!.startsWith('-')))
  /* 任何不认识的参数都只打印用法，绝不发起真实运行 */
  if (help || unknown.length || missing) {
    console.log(USAGE)
    return help && !unknown.length && !missing ? 0 : 2
  }
  /* 进程级的收尾只属于这个独立入口：信号或进程异常都转成对本次运行的撤销，沙箱由 runner 回收 */
  const controller = new AbortController()
  const causes: string[] = []
  const interrupt = () => {
    causes.push('收到终止信号')
    controller.abort()
  }
  const fail = (error: unknown) => {
    causes.push(`进程异常：${errorMessage(error)}`)
    controller.abort()
  }
  process.once('SIGINT', interrupt)
  process.once('SIGTERM', interrupt)
  process.on('uncaughtException', fail)
  process.on('unhandledRejection', fail)
  let result: WechatRunResult
  try {
    result = await runWechatReport({ requestText: value('--request') ?? ACCEPTANCE_REQUEST, store: value('--store') ?? DEFAULT_STORE, signal: controller.signal })
  } finally {
    process.removeListener('SIGINT', interrupt)
    process.removeListener('SIGTERM', interrupt)
    process.removeListener('uncaughtException', fail)
    process.removeListener('unhandledRejection', fail)
  }
  const checks = await verify(result)
  if (args.includes('--json')) console.log(JSON.stringify({ result, checks }, null, 2))
  else print(result, checks)
  for (const cause of causes) console.error(`${cause}；沙箱已回收，本次运行未完成`)
  return causes.length ? 1 : checks.some((check) => !check.ok) ? 1 : 0
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    (code) => {
      process.exitCode = code
    },
    (error) => {
      process.exitCode = 1
      console.error(`${error instanceof SandboxError ? `${error.code}：` : ''}${errorMessage(error)}`)
    },
  )
}

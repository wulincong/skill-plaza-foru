#!/usr/bin/env node
/* 沙箱内的共享查询入口，安装在 talent-data-query/scripts/query.mjs 的位置，命令行契约与原入口相同。
   不接触数据库的操作（capabilities、catalog、inspect、export）直接用安装的真实实现；
   需要数据库的操作（resolve、plan、query）交给宿主受信网关执行，工件原样写回当前工作区。
   沙箱里没有连接配置，也拿不到密码。 */

import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { runCli } from '../../../../scripts/talent-data-query.mjs'

const DATABASE_COMMANDS = new Set(['resolve', 'plan', 'query'])
const MAX_REQUEST_BYTES = 65536
const MAX_ARTIFACT_BYTES = 256 * 1024 * 1024

/* 与共享工具的错误输出同形，调用方不必区分是谁给出的诊断 */
function fail(code, message) {
  process.stdout.write(`${JSON.stringify({ schema: 'talent-error/1', status: 'failed', errors: [{ code, message, retryable: false }] })}\n`)
  process.exitCode = 1
}

/* 只写进当前工作区的 data/ 下。路径来自网关，仍然逐段核对。返回写入的字节数 */
async function restore(file) {
  if (typeof file.path !== 'string' || isAbsolute(file.path) || /[\\\0]/.test(file.path)) return 0
  const parts = file.path.split('/')
  if (parts[0] !== 'data' || parts.some((part) => !part || part === '.' || part === '..')) return 0
  const data = Buffer.from(String(file.data ?? ''), 'base64')
  const target = resolve(process.cwd(), file.path)
  if (relative(process.cwd(), target).split(sep)[0] !== 'data') return 0
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, data, { mode: file.mode ?? 0o644 })
  return data.length
}

async function viaGateway(argv) {
  const [command, ...rest] = argv
  const gateway = String(process.env.PLAZA_GATEWAY_URL || '').replace(/\/v1\/?$/, '')
  if (!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(gateway)) {
    fail('CONFIG_MISSING', '平台没有提供受信查询入口')
    return
  }
  const args = [...rest]
  let request
  const index = args.indexOf('--request')
  if (index >= 0) {
    const file = resolve(process.cwd(), String(args[index + 1] ?? ''))
    const info = await stat(file).catch(() => null)
    if (!info?.isFile()) {
      fail('INVALID_REQUEST', '请求文件不存在')
      return
    }
    if (info.size > MAX_REQUEST_BYTES) {
      fail('INVALID_REQUEST', '请求文件超过 64KB 上限')
      return
    }
    try {
      request = JSON.parse(await readFile(file, 'utf8'))
    } catch {
      fail('INVALID_REQUEST', '请求文件不是有效 JSON')
      return
    }
    args[index + 1] = 'request.json'
  }
  let reply
  try {
    const response = await fetch(`${gateway}/talent/${command}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ args, request }),
      signal: AbortSignal.timeout(420000),
    })
    reply = await response.json()
  } catch {
    fail('EXECUTION_ERROR', '受信查询入口不可达或超时')
    return
  }
  if (!reply || reply.ok !== true) {
    fail(reply?.code ?? 'EXECUTION_ERROR', reply?.message ?? '受信查询服务执行失败')
    return
  }
  /* 真实 CLI 先落盘再输出摘要，这里保持同样的先后 */
  let restored = 0
  for (const file of reply.files ?? []) {
    restored += await restore(file)
    if (restored > MAX_ARTIFACT_BYTES) {
      fail('INVALID_ARTIFACT', '查询工件超过体积上限')
      return
    }
  }
  process.stdout.write(reply.stdout)
  process.exitCode = reply.exitCode
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const argv = process.argv.slice(2)
  if (argv[0] && DATABASE_COMMANDS.has(argv[0])) await viaGateway(argv)
  else await runCli(argv)
}

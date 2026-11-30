/* 沙箱内受管取数的执行端。广场的 talent_query 原生工具（talent-data-query/scripts/pi-tools.mjs）负责工具定义、
   参数校验与本轮预算，这里只替换“执行”：产业解析与统计查询交给宿主任务网关上的共享查询技能，
   工件原样写回当前工作区的 data/ 下，再按共享工具的规则离线核验。
   沙箱里没有连接配置，也拿不到密码；SQL 只在宿主上出现。 */

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { readResult } from '../scripts/talent-data/artifacts.mjs'
import { fail } from '../scripts/talent-data/core.mjs'
import { queryDemand } from '../scripts/talent-data/demand.mjs'

const MAX_ARTIFACT_BYTES = 256 * 1024 * 1024

function gateway() {
  const base = String(process.env.PLAZA_GATEWAY_URL || '').replace(/\/v1\/?$/, '')
  if (!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(base)) fail('CONFIG_MISSING', '平台没有提供受信查询入口')
  return base
}

/* 把网关的拒绝翻译成共享工具的诊断码：范围不符与格式错误可以改了再提，额度和授权不能 */
function rejection(reply) {
  const code = String(reply?.code ?? 'EXECUTION_ERROR')
  if (code === 'OUT_OF_SCOPE') return 'SCOPE_MISMATCH'
  if (code === 'QUERY_BUDGET_EXCEEDED') return 'QUERY_BUDGET_EXCEEDED'
  if (code === 'INVALID_REQUEST') return 'INVALID_REQUEST'
  return 'EXECUTION_ERROR'
}

async function call(command, body, signal) {
  let response
  try {
    response = await fetch(`${gateway()}/talent/${command}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(420000)]) : AbortSignal.timeout(420000),
    })
  } catch (error) {
    if (signal?.aborted) fail('QUERY_ABORTED', '查询已取消')
    fail('EXECUTION_ERROR', '受信查询入口不可达或超时')
  }
  const reply = await response.json().catch(() => null)
  if (!response.ok || !reply || reply.ok !== true) fail(rejection(reply), reply?.message || '受信查询服务执行失败')
  return reply
}

/* 工件回到当前工作区的 data/ 下。路径来自网关，仍然逐段核对。返回写入的字节数 */
async function restore(file, workspace) {
  if (typeof file.path !== 'string' || isAbsolute(file.path) || /[\\\0]/.test(file.path)) return 0
  const parts = file.path.split('/')
  if (parts[0] !== 'data' || parts.some((part) => !part || part === '.' || part === '..')) return 0
  const data = Buffer.from(String(file.data ?? ''), 'base64')
  const target = resolve(workspace, file.path)
  if (relative(workspace, target).split(sep)[0] !== 'data') return 0
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, data, { mode: file.mode ?? 0o644 })
  return data.length
}

function output(stdout) {
  try {
    return JSON.parse(stdout)
  } catch {
    return null
  }
}

export function gatewayDemand(raw, options) {
  const resolver = {
    async search(kind, name) {
      const resolved = await call('resolve', {args:['--kind', kind, '--name', name]}, options.signal)
      const match = output(resolved.stdout)
      if (resolved.exitCode !== 0 || !Array.isArray(match?.candidates)) fail('EXECUTION_ERROR', '产业解析未返回有效目录')
      return match
    },
  }
  async function executeQuery(request, {workspace, signal, onStage}) {
    request.output.previewRows = 0
    onStage({stage:'database', state:'started'})
    const reply = await call('query', {request}, signal)
    const summary = output(reply.stdout)
    if (summary?.schema === 'talent-error/1') {
      const error = summary.errors?.[0]
      fail(error?.code || 'EXECUTION_ERROR', error?.message || '受信查询未成功')
    }
    if (reply.exitCode !== 0 || typeof summary?.artifacts?.result !== 'string') fail('INVALID_ARTIFACT', '受信查询缺少结果文件')
    let restored = 0
    for (const file of reply.files || []) {
      restored += await restore(file,workspace)
      if (restored > MAX_ARTIFACT_BYTES) fail('INVALID_ARTIFACT','查询工件超过体积上限')
    }
    onStage({stage:'database', state:'completed', queryCount:summary.execution?.queryCount, requestId:summary.requestId})
    onStage({stage:'aggregation', state:'started'})
    const result = await readResult(summary.artifacts.result,workspace)
    onStage({stage:'aggregation', state:'completed'})
    return result
  }
  return queryDemand(raw,{...options,resolver,executeQuery})
}

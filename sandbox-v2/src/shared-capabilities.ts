import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { extractPage, search } from '../../scripts/web-search.mjs'
import { sandboxKnowledgeService } from '../../web/server/lib/weknora.ts'

export interface TaskCapabilities {
  talent: boolean
  web: boolean
  knowledge: boolean
  ownerId?: string
  metrics?: readonly string[]
}

const fetchScript = fileURLToPath(new URL('../bin/public-page.py', import.meta.url))
const exec = promisify(execFile)

export class CapabilityError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export function knowledgeLibraries(owner: string | undefined): string[] {
  if (!owner) return []
  const raw = process.env.PLAZA_TASK_KB_GRANTS
  if (!raw) return []
  let rules
  try { rules = JSON.parse(raw) } catch { throw new CapabilityError(503, '知识库授权配置无效') }
  if (!rules || Array.isArray(rules) || typeof rules !== 'object') throw new CapabilityError(503, '知识库授权配置无效')
  const values: string[] = []
  for (const name of ['*', owner]) {
    if (!Object.hasOwn(rules, name)) continue
    const ids = rules[name]
    if (!Array.isArray(ids) || !ids.every(id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id))) {
      throw new CapabilityError(503, '知识库授权列表无效')
    }
    values.push(...ids)
  }
  return [...new Set(values)]
}

export async function queryKnowledge(owner: string | undefined, input: Record<string, unknown>, signal: AbortSignal) {
  const ids = knowledgeLibraries(owner)
  if (!ids.length) throw new CapabilityError(403, '当前用户未获知识库授权')
  try {
    const service = sandboxKnowledgeService(ids)
    if (input.operation === 'bases') return { status: 'ok', items: ids.map(id => ({ id })) }
    return await service.execute(input, signal)
  } catch (error) {
    const status = (error as {status?: string}).status
    if (status === 'invalid_request') throw new CapabilityError(400, '知识库检索参数无效')
    if (status === 'forbidden') throw new CapabilityError(403, '知识库资料超出授权范围')
    if (status === 'not_found') throw new CapabilityError(404, '知识库资料不存在')
    throw new CapabilityError(503, '知识库凭据或上游服务不可用')
  }
}

async function readPage(url: string, signal: AbortSignal): Promise<{url: string; html: string}> {
  if (url.length > 8192 || !/^https?:\/\//i.test(url)) throw new CapabilityError(400, '网页地址无效')
  const { stdout } = await exec('python3', ['-I', fetchScript, url], { signal, timeout: 15_000, maxBuffer: 12 * 1024 * 1024 })
  const result = JSON.parse(stdout)
  if (result.error) throw new CapabilityError(422, result.error)
  return result
}

export async function queryWeb(operation: string, input: Record<string, unknown>, signal: AbortSignal) {
  if (operation === 'fetch') {
    if (typeof input.url !== 'string') throw new CapabilityError(400, '缺少网页地址')
    const page = await readPage(input.url, signal)
    return { ok: true, url: page.url, ...extractPage(page.html, 10000) }
  }
  if (typeof input.query !== 'string' || !input.query.trim() || input.query.length > 500) throw new CapabilityError(400, '检索词需 1 至 500 字')
  const count = input.count ?? 5
  if (!Number.isInteger(count) || Number(count) < 1 || Number(count) > 10) throw new CapabilityError(400, '结果数量需为 1 至 10')
  const results = await search(input.query, Number(count), async (url: string) => (await readPage(url, signal)).html)
  signal.throwIfAborted()
  return { ok: true, status: results.length ? 'ok' : 'empty', results }
}

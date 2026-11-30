/** Same-origin entry for the sandbox task API. Off unless PLAZA_TASK_API_URL is configured.
 * The plaza login cookie is scoped to /api/auth, so task queries, events and deliverables
 * share that path and ride the same cookie. The proxy forwards bytes unchanged: it never
 * parses, caches or rewrites a request, and the task API still authenticates every call. */
import { request as httpRequest, type IncomingMessage, type ServerResponse } from 'node:http'

export const TASK_API_PREFIX = '/api/auth/sandbox'

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])

export function createTaskApiProxy(options: { target: string }): (req: IncomingMessage, res: ServerResponse) => boolean {
  const target = new URL(options.target)
  /* 任务 API 只以明文 HTTP 监听本机回环地址；传输加密由站点入口承担，不在这里配置 */
  if (target.protocol !== 'http:' || !LOOPBACK.has(target.hostname) || target.username || target.password || target.pathname !== '/' || target.search || target.hash) {
    throw new Error('PLAZA_TASK_API_URL 必须是本机回环地址的 http origin，例如 http://127.0.0.1:8790')
  }
  return (req, res) => {
    const rawPath = (req.url || '/').split('?')[0]
    if (rawPath !== TASK_API_PREFIX && !rawPath.startsWith(`${TASK_API_PREFIX}/`)) return false
    const headers = { ...req.headers, host: target.host }
    const upstream = httpRequest(new URL(req.url || '/', target), { method: req.method, headers }, (back) => {
      res.writeHead(back.statusCode ?? 502, back.headers)
      back.pipe(res)
    })
    upstream.on('error', () => {
      if (res.headersSent) res.destroy()
      else {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({ error: '任务服务暂不可用，请稍后重试' }))
      }
    })
    res.on('close', () => upstream.destroy())
    req.pipe(upstream)
    return true
  }
}

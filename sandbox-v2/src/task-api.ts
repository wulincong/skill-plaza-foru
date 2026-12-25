/* 本机内部任务 API：只监听回环地址，缺省拒绝所有带 Origin 的请求，公开访问默认关闭。
   接口位于 /api/auth/sandbox 之下：广场登录 Cookie 限定在 /api/auth 路径，任务、事件与成品读取因此与登录同路径，
   浏览器不需要接触平台令牌，也不需要放宽 Cookie 的作用路径。
   每个入口都先确定登录身份，再以该身份查询任务：别人的任务与不存在的任务同样返回 404。
   API 不保存任何执行状态，任务、输入和事件都在任务库里，进程重启不影响 Worker 与任务。 */

import type { Attachment } from './materials.ts'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { dirname, join } from 'node:path'
import { discardWechatCheckpoint } from './checkpoint.ts'
import { handleDelivery } from '../../web/server/lib/delivery.ts'
import { loadSkillRegistry } from './skill-registry.ts'
import { TASK_API_PREFIX } from '../../web/server/lib/taskApiProxy.ts'
import { errorMessage } from './errors.ts'
import { identify, tokenOf, type Identity, type IdentitySource } from './identity.ts'
import { QueueError, TERMINAL_STATUSES, type Task, type TaskStore } from './task-store.ts'

export const API_PREFIX = TASK_API_PREFIX
export const DEFAULT_API_PORT = 8790
/* 终态事件：订阅方收到后流结束 */
const STOP_EVENTS = ['task.succeeded', 'task.failed', 'task.cancelled', 'task.interrupted', 'task.paused']
const MAX_BODY_BYTES = 17 * 1024 * 1024
const ACCEPTED_FIELDS = ['requestText', 'requestId', 'skill','attachments','previousTaskId']
const OWNER_FIELDS = ['ownerId', 'owner', 'owner_id', 'userId', 'user', 'user_id', 'tenantId', 'tenant_id']

interface DeliveryMetadata {
  web: { name: string; entry: string; paths: string[] }[]
  files: { name: string; stored: string; filename: string }[]
}

export interface TaskApiOptions {
  store: TaskStore
  /* 按顺序尝试的身份来源 */
  sources: IdentitySource[]
  /* 私有成品目录，与 runner 的 store 参数同一目录 */
  deliveriesDir: string
  /* 允许发起请求的浏览器来源；缺省为空，即拒绝所有带 Origin 的请求 */
  allowedOrigins?: string[]
  /** 已验明身份后的完整账号标识，显式空名单关闭全部账号入口。 */
  invitedOwners?: readonly string[]
  host?: string
  port?: number
  pollMs?: number
}

export interface TaskApi {
  port: number
  url: string
  close(): Promise<void>
}

type Handler = (who: Identity, req: IncomingMessage, res: ServerResponse, url: URL, match: RegExpMatchArray) => Promise<void>

function json(res: ServerResponse, status: number, data: unknown) {
  if (res.headersSent) return
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY_BYTES) throw new QueueError('INVALID', '请求体过大')
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/* 对外的任务视图：宿主路径不出现，成品用任务内的相对入口表示 */
function summary(task: Task): Record<string, unknown> {
  return {
    id: task.id,
    status: task.status,
    skill: task.skill,
    requestId: task.requestId,
    requestText: task.requestText,
    revision: task.revision,
    createdAt: task.createdAt,
    startedAt: task.startedAt,
    finishedAt: task.finishedAt,
    cancelRequestedAt: task.cancelRequestedAt,
    pauseRequestedAt: task.pauseRequestedAt,
    phase: task.phase,
    step: task.step,
    resumes: task.resumes,
    hasCheckpoint: Boolean(task.checkpoint),
    canResume: task.status === 'paused' || (['failed','interrupted'].includes(task.status) && Boolean(task.checkpoint)),
    lastSeq: task.lastSeq,
    error: task.error,
    attemptId: task.attemptId,
    runId: task.runId,
    hasDelivery: task.status === 'succeeded' && Boolean(task.result?.delivery),
  }
}

async function detail(task: Task, deliveriesDir: string): Promise<Record<string, unknown>> {
  const view = summary(task)
  const result = task.result
  if (!result) return { ...view, result: null }
  const base = `${API_PREFIX}/tasks/${task.id}`
  let delivery: Record<string, unknown> | null = null
  if (task.status === 'succeeded' && result.delivery) {
    let names: string[] = []
    try {
      const metadata = JSON.parse(await readFile(join(deliveriesDir, result.delivery.id, 'metadata.json'), 'utf8')) as DeliveryMetadata
      names = metadata.files.map((item) => item.filename)
    } catch {
      names = []
    }
    delivery = {
      files: result.delivery.files,
      bytes: result.delivery.bytes,
      web: result.delivery.web,
      downloads: result.delivery.downloads,
      webPath: `${base}/web/`,
      webPaths: Array.from({ length: result.delivery.web }, (_, index) => `${base}/pages/${index}/`),
      downloadNames: names,
      downloadPaths: names.map((_name, index) => `${base}/downloads/${index}`),
    }
  }
  /* 摘要里的每一项都按字段兜底：旧版本或残缺的摘要不影响任务详情可读 */
  const counts = result.turn ?? {}
  return {
    ...view,
    result: {
      outcome: result.outcome,
      phase: result.phase,
      errors: Array.isArray(result.errors) ? result.errors : [],
      image: { id: result.image?.id ?? '', tag: result.image?.tag ?? '', piVersion: result.image?.piVersion ?? '' },
      model: result.model ?? null,
      sandbox: result.sandbox
        ? { runtime: result.sandbox.runtime, user: result.sandbox.user, readonlyRootfs: result.sandbox.readonlyRootfs, networks: result.sandbox.networks ?? [], mounts: result.sandbox.mounts ?? [], shmBytes: result.sandbox.shmBytes ?? 0 }
        : null,
      attestation: result.attestation ?? null,
      turn: { toolCalls: counts.toolCalls ?? 0, failedToolCalls: counts.failedToolCalls ?? 0, toolsByName: counts.toolsByName ?? {}, finalText: counts.finalText ?? '' },
      gateway: result.gateway ?? null,
      timingsMs: result.timingsMs ?? {},
      delivery,
    },
  }
}

export async function startTaskApi(options: TaskApiOptions): Promise<TaskApi> {
  const store = options.store
  const registry = await loadSkillRegistry()
  const allowedOrigins = new Set(options.allowedOrigins ?? [])
  const invitedOwners = options.invitedOwners === undefined ? null : new Set(options.invitedOwners)
  const cookieNames = options.sources.flatMap((source) => source.cookieNames ?? [])
  type Subscriber = { taskId: string; cursor: number; res: ServerResponse; lastWrite: number }
  const subscribers = new Set<Subscriber>()
  function replay(subscriber: Subscriber): string | undefined {
    const events = store.events(subscriber.taskId, subscriber.cursor)
    for (const event of events) {
      subscriber.res.write(`id: ${event.seq}\nevent: ${event.kind}\ndata: ${JSON.stringify({ seq: event.seq, at: event.at, kind: event.kind, payload: event.payload })}\n\n`)
      subscriber.cursor = event.seq
      subscriber.lastWrite = Date.now()
    }
    return events.at(-1)?.kind
  }
  async function servePage(req: IncomingMessage, res: ServerResponse, id: string, index: number, suffix: string | undefined, url: URL, ownerOnly: boolean) {
    let path = suffix?.slice(1)
    if (!path) {
      try {
        const metadata = JSON.parse(await readFile(join(options.deliveriesDir, id, 'metadata.json'), 'utf8')) as DeliveryMetadata
        path = metadata.web[index].entry.split('/').map(encodeURIComponent).join('/')
      } catch { return json(res, 404, { error: '网页不存在' }) }
      if (!url.pathname.endsWith('/') || path.includes('/')) {
        res.writeHead(302, { Location: url.pathname.replace(/\/?$/, '/') + path, 'Cache-Control': 'no-store' }).end()
        return
      }
    }
    req.url = `/p/${id}/${index}/${path}`
    handleDelivery(req, res, options.deliveriesDir, ownerOnly ? 'private-static' : 'default', true)
  }
  const routes: [RegExp, Handler][] = [
    [/^\/skills$/, async (_who, req, res) => {
      if (req.method !== 'GET') return json(res, 405, { error: '只允许读取技能目录' })
      json(res, 200, { skills: registry.listed().map(({ id, name, description }) => ({ id, name, description })) })
    }],
    [/^\/tasks$/, async (who, req, res, url) => {
      if (req.method === 'POST') {
        let body: unknown
        try {
          body = JSON.parse(await readBody(req))
        } catch (error) {
          throw error instanceof QueueError ? error : new QueueError('INVALID', '请求体不是合法 JSON')
        }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new QueueError('INVALID', '请求体必须是对象')
        const input = body as Record<string, unknown>
        if (OWNER_FIELDS.some((field) => field in input)) throw new QueueError('INVALID', '任务所有者由登录身份决定，请求里不能指定')
        const extra = Object.keys(input).filter((key) => !ACCEPTED_FIELDS.includes(key))
        if (extra.length) throw new QueueError('INVALID', `不支持的字段：${extra.join('、')}`)
        const requestText = input.requestText
        if (typeof requestText !== 'string') throw new QueueError('INVALID', 'requestText 必须是字符串')
        const skill = input.skill === undefined ? 'wechat-report' : input.skill
        const spec = typeof skill === 'string' ? registry.get(skill) : null
        if (!spec) throw new QueueError('INVALID', '未登记的智能体')
        if (!input.previousTaskId && spec.hooks.accepts && !spec.hooks.accepts(requestText)) throw new QueueError('INVALID', '任务内容与所选智能体不匹配')
        /* 客户端不带 requestId 时由服务端生成并返回；需要重试去重的调用方应自己固定 requestId */
        const requestId = input.requestId === undefined ? randomBytes(12).toString('hex') : input.requestId
        const { task, created } = store.submit({ ownerId: who.ownerId, requestId: requestId as string, skill: spec.id, requestText, attachments: input.attachments as Attachment[] | undefined, previousTaskId: input.previousTaskId as string | undefined })
        json(res, created ? 202 : 200, { task: await detail(task, options.deliveriesDir) })
        return
      }
      if (req.method === 'GET') {
        json(res, 200, { tasks: store.list(who.ownerId, Number(url.searchParams.get('limit')) || 50).map(summary) })
        return
      }
      json(res, 405, { error: '不支持的请求方法' })
    }],
    [/^\/tasks\/([a-z0-9-]+)$/, async (who, req, res, _url, match) => {
      if (req.method !== 'GET') {
        json(res, 405, { error: '不支持的请求方法' })
        return
      }
      const task = store.get(who.ownerId, match[1])
      if (!task) {
        json(res, 404, { error: '任务不存在' })
        return
      }
      json(res, 200, { task: await detail(task, options.deliveriesDir) })
    }],
    [/^\/tasks\/([a-z0-9-]+)\/events$/, async (who, req, res, url, match) => {
      if (req.method !== 'GET') {
        json(res, 405, { error: '不支持的请求方法' })
        return
      }
      const taskId = match[1]
      const task = store.get(who.ownerId, taskId)
      if (!task) {
        json(res, 404, { error: '任务不存在' })
        return
      }
      const header = req.headers['last-event-id']
      const raw = typeof header === 'string' && header ? header : (url.searchParams.get('after') ?? '0')
      if (!/^\d{1,15}$/.test(raw)) throw new QueueError('INVALID', '事件游标必须是非负整数')
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-store',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        'Content-Security-Policy': "default-src 'none'",
      })
      res.write('retry: 2000\n\n')
      const subscriber = { taskId, cursor: Number(raw), res, lastWrite: Date.now() }
      const lastKind = replay(subscriber)
      const idle = task.status === 'paused' || TERMINAL_STATUSES.includes(task.status)
      if (lastKind ? STOP_EVENTS.includes(lastKind) : idle && subscriber.cursor >= task.lastSeq) {
        res.end()
        return
      }
      subscribers.add(subscriber)
      req.on('close', () => subscribers.delete(subscriber))
    }],
    [/^\/tasks\/([a-z0-9-]+)\/(cancel|pause|resume)$/, async (who, req, res, _url, match) => {
      if (req.method !== 'POST') {
        json(res, 405, { error: '不支持的请求方法' })
        return
      }
      let task: Task | null
      if (match[2] === 'pause') {
        const current = store.get(who.ownerId, match[1])
        if (current?.status === 'running' && !registry.get(current.skill)?.pause) {
          return json(res, 409, {error: '该智能体仅支持排队时暂停'})
        }
        task = store.requestPause(who.ownerId, match[1])
      }
      else if (match[2] === 'resume') task = store.resume(who.ownerId, match[1])
      else task = store.requestCancel(who.ownerId, match[1])
      if (!task) {
        json(res, 404, { error: '任务不存在' })
        return
      }
      if (task.status === 'cancelled' && task.checkpoint && store.clearCheckpoint(task.id, task.checkpoint.id)) {
        // 状态已经提交。若宿主此时退出，Worker 下次启动会清理没有引用的快照。
        await discardWechatCheckpoint(dirname(store.file), task.checkpoint).catch(() => undefined)
        task.checkpoint = null
      }
      json(res, 202, { task: await detail(task, options.deliveriesDir) })
    }],
    [/^\/tasks\/([a-z0-9-]+)\/publications\/(\d{1,6})$/, async (who, req, res, _url, match) => {
      if (!['GET','POST','DELETE'].includes(req.method ?? '')) return json(res, 405, { error: '不支持的请求方法' })
      const task = store.get(who.ownerId, match[1])
      const index = Number(match[2])
      if (task?.status !== 'succeeded' || !task.result?.delivery || index >= task.result.delivery.web) return json(res, 404, { error: '网页不存在' })
      const action = req.method === 'POST' ? 'publish' : req.method === 'DELETE' ? 'revoke' : 'read'
      const token = store.publicationForOwner(who.ownerId, task.id, index, action)
      json(res, 200, { path: token ? `${API_PREFIX}/published/${token}/` : null })
    }],
    [/^\/tasks\/([a-z0-9-]+)\/(web|pages\/\d{1,6}|downloads)(\/.*)?$/, async (who, req, res, url, match) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: '不支持的请求方法' })
      const task = store.get(who.ownerId, match[1])
      const delivery = task?.result?.delivery
      if (!task) return json(res, 404, { error: '任务不存在' })
      if (task.status !== 'succeeded' || !delivery) return json(res, 404, { error: '任务没有可读取的成品' })
      if (match[2] === 'downloads') {
        const index = (match[3] ?? '').slice(1)
        if (!/^\d{1,6}$/.test(index)) return json(res, 404, { error: '文件不存在' })
        req.url = `/api/deliveries/${delivery.id}/files/${index}`
        handleDelivery(req, res, options.deliveriesDir, 'default', true)
        return
      }
      await servePage(req, res, delivery.id, match[2] === 'web' ? 0 : Number(match[2].slice(6)), match[3], url, true)
    }],
  ]

  const server: Server = createServer((req, res) => {
    void (async () => {
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Referrer-Policy', 'no-referrer')
      const url = new URL(req.url || '/', 'http://internal.invalid')
      const published = /^\/published\/([a-f0-9]{48})(\/.*)?$/.exec(url.pathname.slice(API_PREFIX.length))
      if (url.pathname.startsWith(API_PREFIX + '/') && published) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: '只允许读取网页' })
        const page = store.publishedPage(published[1])
        if (!page) return json(res, 404, { error: '分享不存在或已撤销' })
        await servePage(req, res, page.delivery_id, page.web_index, published[2], url, false)
        return
      }
      const origin = req.headers.origin
      if (origin && !allowedOrigins.has(origin)) {
        res.setHeader('Cache-Control', 'no-store')
        json(res, 403, { error: '请求来源未获准访问' })
        return
      }
      if (url.pathname === `${API_PREFIX}/ready` && req.method === 'GET') {
        const health = store.readiness()
        json(res, health.ready ? 200 : 503, health)
        return
      }
      if (url.pathname === `${API_PREFIX}/health` && req.method === 'GET') {
        const lease = store.lease()
        json(res, 200, { ok: true, ...store.readiness(), service: 'plaza-sandbox-tasks', identitySources: options.sources.map((source) => source.name), worker: lease ? { heartbeatAt: lease.heartbeatAt } : null, tasks: store.counts() })
        return
      }
      if (!url.pathname.startsWith(`${API_PREFIX}/`)) {
        json(res, 404, { error: '接口不存在' })
        return
      }
      try {
        const token = tokenOf(req, cookieNames)
        if (!token) {
          json(res, 401, { error: '请先登录' })
          return
        }
        const who = await identify(token, options.sources)
        if (!who.ok) {
          json(res, who.reason === 'unavailable' ? 503 : 401, { error: who.reason === 'unavailable' ? '登录服务暂不可用，请稍后重试' : '登录已失效，请重新登录' })
          return
        }
        if (invitedOwners && !invitedOwners.has(who.identity.ownerId)) {
          json(res, 403, { error: '该账号尚未获邀使用任务服务' })
          return
        }
        const rest = url.pathname.slice(API_PREFIX.length)
        for (const [pattern, handler] of routes) {
          const match = pattern.exec(rest)
          if (!match) continue
          await handler(who.identity, req, res, url, match)
          return
        }
        json(res, 404, { error: '接口不存在' })
      } catch (error) {
        if (error instanceof QueueError) json(res, error.status, { error: error.message })
        else {
          console.error('[task-api] 请求处理失败', errorMessage(error))
          json(res, 500, { error: '任务服务内部错误' })
        }
      }
    })()
  })

  const timer = setInterval(() => {
    const now = Date.now()
    for (const subscriber of subscribers) {
      let terminal = false
      try {
        terminal = STOP_EVENTS.includes(replay(subscriber) ?? '')
        if (!terminal && now - subscriber.lastWrite >= 15_000) {
          subscriber.res.write(': keep-alive\n\n')
          subscriber.lastWrite = now
        }
      } catch {
        terminal = true
      }
      if (terminal) {
        subscribers.delete(subscriber)
        subscriber.res.end()
      }
    }
  }, options.pollMs ?? 300)

  const host = options.host ?? '127.0.0.1'
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port ?? DEFAULT_API_PORT, host, () => resolve())
  })
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : options.port ?? DEFAULT_API_PORT
  return {
    port,
    url: `http://${host}:${port}${API_PREFIX}`,
    async close() {
      clearInterval(timer)
      for (const subscriber of subscribers) subscriber.res.end()
      subscribers.clear()
      server.closeAllConnections()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}

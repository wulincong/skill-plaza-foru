/* 受信网关：宿主上的窄接口，沙箱唯一能到达的服务。
   - 每个运行一个短期令牌。连接先握手鉴权，令牌随运行结束吊销；握手之后才是普通 HTTP。
   - 模型：只放行一个已授权的模型，转发到上游。上游地址与凭据由网关持有，不进入沙箱。
   - 取数：只接受 resolve、plan、query 三个命令，交给宿主安装的共享查询工具执行，
     数据库配置由该工具自己读取。工件原样交回，由沙箱里的离线 inspect 核验。
   - 其余路径一律 404。审计只记状态、耗时与字节，不记密钥、请求头和 SQL。 */

import { processDocument } from './documents.ts'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { connect, createServer, type Server, type Socket } from 'node:net'
import { Readable } from 'node:stream'
import type { ReadableStream } from 'node:stream/web'
import { CapabilityError, queryKnowledge, queryWeb, type TaskCapabilities } from './shared-capabilities.ts'
import { SandboxError } from './errors.ts'
import { canonicalTalentRequest, validateTalentScope, type WechatScope } from './wechat-scope.ts'

export interface GatewayLimits {
  grantLifetimeMs: number
  modelRequests: number
  modelRequestBytes: number
  /** 上游连续多久没有返回任何字节就中止这次调用 */
  modelIdleMs: number
  talentQueries: number
  talentResolves: number
  talentPlans: number
}

export const DEFAULT_GATEWAY_LIMITS: GatewayLimits = {
  grantLifetimeMs: 25 * 60_000,
  modelRequests: 200,
  modelRequestBytes: 16 * 1024 * 1024,
  modelIdleMs: 180_000,
  talentQueries: 4,
  talentResolves: 16,
  talentPlans: 8,
}

const MAX_REQUEST_JSON_BYTES = 65536
const MAX_STDOUT_BYTES = 64 * 1024 * 1024
const MAX_ARTIFACT_BYTES = 256 * 1024 * 1024
const TALENT_COMMANDS = ['resolve', 'plan', 'query'] as const
type TalentCommand = (typeof TALENT_COMMANDS)[number]
const TALENT_BUDGET: Record<TalentCommand, 'talentResolves' | 'talentPlans' | 'talentQueries'> = {
  resolve: 'talentResolves',
  plan: 'talentPlans',
  query: 'talentQueries',
}

export interface GatewayGrant {
  token: string
  runId: string
}

export interface GatewayAuditEntry {
  at: string
  runId: string
  kind: 'model' | 'talent' | 'web' | 'knowledge' | 'document' | 'access'
  route: string
  status: number
  ms: number
  requestBytes: number
  responseBytes: number
  detail?: Record<string, unknown>
}

export interface GatewayOptions {
  /** 已授权的模型：提供方名、模型名与上游基址（不含 /chat/completions） */
  model: { provider: string; modelId: string; upstream: string; headers?: Record<string, string> }
  limits?: Partial<GatewayLimits>
  /** 共享查询 CLI 所在的仓库；缺省为本仓库 */
  repository?: string
  /** 每次取数调用的工作目录与状态目录的根；缺省是进程私有的临时目录 */
  talentRoot?: string
}

interface Grant {
  capabilities: TaskCapabilities
  calls: { web: number; knowledge: number; latex:number }
  scope?: WechatScope
  cancellation: AbortController
  expiry: NodeJS.Timeout
  token: string
  runId: string
  model: number
  talent: Record<TalentCommand, number>
}

interface CallContext {
  at: string
  runId: string
  kind: GatewayAuditEntry['kind']
  route: string
  requestBytes: number
}

export class Gateway {
  readonly audit: GatewayAuditEntry[] = []
  private readonly model: GatewayOptions['model']
  private readonly limits: GatewayLimits
  private readonly repository: string
  private readonly talentRoot: string
  private readonly ownsTalentRoot: boolean
  private readonly grants = new Map<string, Grant>()
  /* 已通过握手的连接 → 令牌 */
  private readonly sockets = new Map<Socket, string>()
  private readonly connections = new Set<Socket>()
  private readonly requests = new Set<Promise<void>>()
  private readonly front: Server
  private readonly http: ReturnType<typeof createHttpServer>
  private port = 0

  constructor(options: GatewayOptions) {
    this.model = options.model
    this.limits = { ...DEFAULT_GATEWAY_LIMITS, ...options.limits }
    this.repository = options.repository ?? join(import.meta.dirname, '..', '..')
    this.ownsTalentRoot = !options.talentRoot
    this.talentRoot = options.talentRoot ?? mkdtempSync(join(tmpdir(), 'plaza-sandbox-gateway-'))
    this.http = createHttpServer((req, res) => {
      const request = this.handle(req, res).catch(() => res.destroy()).then(() => undefined)
      this.requests.add(request)
      void request.finally(() => this.requests.delete(request))
    })
    this.front = createServer({ allowHalfOpen: true }, (socket) => this.handshake(socket))
  }

  /* 只监听宿主回环地址的随机端口；沙箱没有网络，只能经 Worker 的隧道到达这里 */
  async listen(): Promise<number> {
    await new Promise<void>((resolve, reject) => {
      this.front.once('error', reject)
      this.front.listen(0, '127.0.0.1', () => resolve())
    })
    const address = this.front.address()
    if (!address || typeof address === 'string') throw new SandboxError('DOCKER_API', '网关没有拿到监听端口')
    this.port = address.port
    return this.port
  }

  authorize(runId: string, scope?: WechatScope, capabilities: TaskCapabilities = { talent: true, web: false, knowledge: false }): GatewayGrant {
    const token = randomBytes(32).toString('hex')
    const expiry = setTimeout(() => this.revokeToken(token), this.limits.grantLifetimeMs)
    expiry.unref()
    this.grants.set(token, { token, runId, scope, capabilities: { ...capabilities, metrics: capabilities.metrics?.slice() }, calls: { web: 0, knowledge: 0, latex:0 }, expiry, cancellation: new AbortController(), model: 0, talent: { resolve: 0, plan: 0, query: 0 } })
    return { token, runId }
  }

  private revokeToken(token: string): void {
    const grant = this.grants.get(token)
    if (!grant) return
    this.grants.delete(token)
    clearTimeout(grant.expiry)
    grant.cancellation.abort()
    for (const [socket, identity] of this.sockets) if (identity === token) socket.destroy()
  }

  revoke(runId: string): void {
    for (const [token, grant] of this.grants) if (grant.runId === runId) this.revokeToken(token)
  }

  auditFor(runId: string): GatewayAuditEntry[] {
    return this.audit.filter((entry) => entry.runId === runId).map((entry) => ({ ...entry }))
  }

  /* 供隧道使用：连到网关端口并完成握手，返回已鉴权的套接字 */
  async connect(grant: GatewayGrant): Promise<Socket> {
    const socket = connect(this.port, '127.0.0.1')
    await new Promise<void>((resolve, reject) => {
      let seen = Buffer.alloc(0)
      const fail = (message: string) => {
        socket.destroy()
        reject(new SandboxError('START_FAILED', message))
      }
      const onData = (chunk: Buffer) => {
        seen = Buffer.concat([seen, chunk])
        if (seen.length < 3) return
        socket.removeListener('data', onData)
        socket.removeListener('error', onError)
        if (seen.subarray(0, 3).toString('latin1') !== 'OK\n') {
          fail('网关拒绝了本次授权')
          return
        }
        socket.pause()
        if (seen.length > 3) socket.unshift(seen.subarray(3))
        resolve()
      }
      const onError = () => fail('无法连接宿主网关')
      socket.once('close', () => reject(new SandboxError('START_FAILED', '网关握手连接已关闭')))
      socket.on('error', onError)
      socket.on('data', onData)
      socket.write(`AUTH ${grant.token}\n`)
    })
    return socket
  }

  private handshake(socket: Socket) {
    this.connections.add(socket)
    socket.on('error', () => socket.destroy())
    const handshakeDeadline = setTimeout(() => socket.destroy(), 5000)
    socket.on('close', () => {
      clearTimeout(handshakeDeadline)
      this.sockets.delete(socket)
      this.connections.delete(socket)
    })
    let seen = Buffer.alloc(0)
    const onData = (chunk: Buffer) => {
      seen = Buffer.concat([seen, chunk])
      const newline = seen.indexOf(0x0a)
      if (newline < 0) {
        if (seen.length > 256) socket.destroy()
        return
      }
      socket.removeListener('data', onData)
      const grant = seen.subarray(0, newline).toString('latin1').startsWith('AUTH ')
        ? this.grants.get(seen.subarray(5, newline).toString('latin1'))
        : undefined
      const rest = seen.subarray(newline + 1)
      this.log({ at: new Date().toISOString(), runId: grant?.runId ?? '', kind: 'access', route: 'handshake', requestBytes: newline + 1 }, grant ? 200 : 401, 3)
      if (!grant) {
        socket.end('ERR\n')
        return
      }
      clearTimeout(handshakeDeadline)
      this.sockets.set(socket, grant.token)
      socket.pause()
      socket.write('OK\n', () => {
        if (rest.length) socket.unshift(rest)
        this.http.emit('connection', socket)
      })
    }
    socket.on('data', onData)
  }

  private log(context: CallContext, status: number, responseBytes: number, detail?: Record<string, unknown>) {
    this.audit.push({ ...context, status, ms: Date.now() - Date.parse(context.at), responseBytes, ...(detail ? { detail } : {}) })
  }

  private json(res: ServerResponse, context: CallContext, status: number, body: unknown, detail?: Record<string, unknown>) {
    if (res.headersSent) {
      res.end()
      return
    }
    const payload = JSON.stringify(body)
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
    res.end(payload)
    this.log(context, status, Buffer.byteLength(payload), detail)
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const grant = this.grants.get(this.sockets.get(req.socket) ?? '')
    const path = new URL(req.url ?? '/', 'http://gateway').pathname
    const context = (kind: CallContext['kind'] = 'access'): CallContext => ({
      at: new Date().toISOString(),
      runId: grant?.runId ?? '',
      kind,
      route: `${req.method} ${path}`,
      requestBytes: 0,
    })
    if (!grant) {
      this.json(res, context(), 403, { error: { type: 'unauthorized', message: '连接没有通过授权' } })
      return
    }
    const talent = /^\/talent\/(resolve|plan|query)$/.exec(path)
    try {
      if (req.method === 'POST' && path === '/v1/chat/completions') await this.forwardModel(req, res, grant, context('model'))
      else if (req.method === 'POST' && path === '/documents/latex') {
        const audit = context('document')
        if (++grant.calls.latex > 4) return this.json(res, audit, 429, {error:'编译次数已达本轮上限'})
        const body = await readAll(req, 512 * 1024)
        audit.requestBytes = body.length
        try {
          const result = await processDocument('latex', body, grant.cancellation.signal)
          this.json(res, audit, 200, result)
        } catch (error) { this.json(res, audit, 422, {error:error instanceof Error ? error.message : '编译失败'}) }
      }
      else if (req.method === 'POST' && talent) {
        if (!grant.capabilities.talent) this.json(res, context('talent'), 403, { ok: false, code: 'FORBIDDEN', message: '本任务未获数据库查询授权' })
        else await this.runTalent(req, res, grant, context('talent'), talent[1] as TalentCommand)
      } else if (req.method === 'POST' && ['/web/search', '/web/fetch', '/knowledge/query'].includes(path)) {
        const kind = path.startsWith('/web/') ? 'web' : 'knowledge'
        const audit = context(kind)
        if (!grant.capabilities[kind]) return this.json(res, audit, 403, { ok: false, error: '本任务未获该工具授权' })
        const body = await readAll(req, 16 * 1024)
        audit.requestBytes = body.length
        const input = JSON.parse(body.toString('utf8'))
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new CapabilityError(400, '请求体应为对象')
        if (grant.calls[kind] >= 32) return this.json(res, audit, 429, { ok: false, error: '本次任务的工具调用额度已用完' })
        grant.calls[kind]++
        const signal = AbortSignal.any([grant.cancellation.signal, AbortSignal.timeout(60_000)])
        try {
          const data = kind === 'web' ? await queryWeb(path.slice(5), input, signal) : await queryKnowledge(grant.capabilities.ownerId, input, signal)
          signal.throwIfAborted()
          this.json(res, audit, 200, data)
        } catch (error) {
          const status = error instanceof CapabilityError ? error.status : 502
          this.json(res, audit, status, { ok: false, error: error instanceof CapabilityError ? error.message : '外部工具调用中断或失败' })
        }
      }
      else if (req.method === 'GET' && path === '/v1/models') {
        this.json(res, context(), 200, { object: 'list', data: [{ id: this.model.modelId, object: 'model', owned_by: this.model.provider }] })
      } else this.json(res, context(), 404, { error: { type: 'not_found', message: '网关没有这个接口' } })
    } catch (error) {
      if (error instanceof CapabilityError) { this.json(res, context(), error.status, { ok: false, error: error.message }); return }
      const tooLarge = error instanceof RangeError
      this.json(res, context(), tooLarge ? 413 : 400, { error: { type: tooLarge ? 'too_large' : 'bad_request', message: tooLarge ? '请求超过体积上限' : '请求不是有效的 JSON' } })
    }
  }

  private async forwardModel(req: IncomingMessage, res: ServerResponse, grant: Grant, context: CallContext) {
    const body = await readAll(req, this.limits.modelRequestBytes)
    context.requestBytes = body.length
    const request = JSON.parse(body.toString('utf8')) as { model?: unknown; stream?: unknown; messages?: unknown; tools?: unknown }
    const detail = { stream: request.stream === true, messages: Array.isArray(request.messages) ? request.messages.length : 0, tools: Array.isArray(request.tools) ? request.tools.length : 0 }
    if (request.model !== this.model.modelId) {
      this.json(res, context, 403, { error: { type: 'forbidden', message: '这个模型不在本次授权范围内', code: 'model_not_authorized' } }, { reason: 'model_not_authorized' })
      return
    }
    if (grant.model >= this.limits.modelRequests) {
      this.json(res, context, 429, { error: { type: 'budget_exhausted', message: '本次运行的模型调用次数已用完', code: 'model_budget_exhausted' } }, { reason: 'budget_exhausted' })
      return
    }
    grant.model++
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, grant.cancellation.signal])
    const idle = setTimeout(() => controller.abort(), this.limits.modelIdleMs)
    res.on('close', () => controller.abort())
    let responseBytes = 0
    try {
      const upstream = await fetch(`${this.model.upstream.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: '*/*', ...this.model.headers },
        body,
        redirect: 'error',
        signal,
      })
      // 上游的错误页可能回显请求内容，只把状态码交给沙箱
      if (!upstream.ok || !upstream.body) {
        await upstream.body?.cancel()
        this.json(res, context, upstream.status, { error: { type: 'upstream_error', message: '模型服务没有接受这次请求', code: String(upstream.status) } }, { ...detail, upstream: true })
        return
      }
      res.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') || 'application/json' })
      for await (const chunk of Readable.fromWeb(upstream.body as ReadableStream<Uint8Array>)) {
        idle.refresh()
        responseBytes += chunk.length
        if (res.destroyed) break
        if (!res.write(chunk)) await once(res, 'drain', { signal })
      }
      res.end()
      this.log(context, upstream.status, responseBytes, detail)
    } catch {
      // 已经开始回传时只能中止连接；尚未回传则给出明确的错误
      if (res.headersSent) {
        res.end()
        this.log(context, res.statusCode, responseBytes, { ...detail, interrupted: true })
      } else {
        this.json(res, context, 502, { error: { type: 'gateway_error', message: '模型服务连接失败或超时' } }, detail)
      }
    } finally {
      clearTimeout(idle)
    }
  }

  private async runTalent(req: IncomingMessage, res: ServerResponse, grant: Grant, context: CallContext, command: TalentCommand) {
    const body = await readAll(req, 256 * 1024)
    context.requestBytes = body.length
    const call = JSON.parse(body.toString('utf8')) as { args?: unknown; request?: unknown }
    const args = talentArgs(command, call)
    if (!args) {
      this.json(res, context, 400, { ok: false, code: 'INVALID_REQUEST', message: '取数命令或参数不符合共享查询契约' }, { command, reason: 'invalid_arguments' })
      return
    }
    let permitted: boolean
    try {
      if (command !== 'resolve') call.request = canonicalTalentRequest(grant.scope, call.request)
      permitted = validateTalentScope(grant.scope, command, call, grant.capabilities.metrics)
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 240) : '取数参数无效'
      this.json(res, context, 400, { ok: false, code: 'INVALID_REQUEST', message }, { command, reason: 'invalid_arguments' })
      return
    }
    if (!permitted) {
      this.json(res, context, 403, { ok: false, code: 'OUT_OF_SCOPE', message: '取数范围必须符合本任务的地区、产业及报告汇总指标' }, { command, reason: 'out_of_scope' })
      return
    }
    if (grant.talent[command] >= this.limits[TALENT_BUDGET[command]]) {
      this.json(res, context, 429, { ok: false, code: 'QUERY_BUDGET_EXCEEDED', message: `本次运行的 ${command} 次数已用完` }, { command, reason: 'budget_exhausted' })
      return
    }
    grant.talent[command]++
    const run = join(this.talentRoot, grant.runId, `${command}-${grant.talent[command]}`)
    await mkdir(run, { recursive: true, mode: 0o700 })
    if (command !== 'resolve') await writeFile(join(run, 'request.json'), JSON.stringify(call.request))
    const outcome = await runCli(join(this.repository, 'scripts', 'talent-data-query.mjs'), args, run, join(this.talentRoot, grant.runId, 'state'), talentTimeout(call.request), grant.cancellation.signal)
    grant.cancellation.signal.throwIfAborted()
    const files = outcome.stdout ? await collectArtifacts(run) : []
    const artifactBytes = files.reduce((total, file) => total + Buffer.byteLength(file.data, 'base64'), 0)
    if (artifactBytes > MAX_ARTIFACT_BYTES) {
      this.json(res, context, 502, { ok: false, code: 'INVALID_ARTIFACT', message: '查询工件超过体积上限' }, { command, reason: 'artifacts_too_large', artifactBytes })
      return
    }
    const payload = JSON.stringify({ ok: true, exitCode: outcome.exitCode, stdout: outcome.stdout, files })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(payload)
    this.log(context, 200, Buffer.byteLength(payload), {
      command,
      exitCode: outcome.exitCode,
      files: files.length,
      artifactBytes,
      ...summarize(outcome.stdout),
      ...(outcome.timedOut ? { timedOut: true } : {}),
      ...(outcome.spawnError ? { spawnError: true } : {}),
    })
  }

  async close(): Promise<void> {
    for (const token of this.grants.keys()) this.revokeToken(token)
    for (const socket of this.connections) socket.destroy()
    await new Promise<void>((resolve) => this.front.close(() => resolve()))
    this.http.close()
    await Promise.allSettled(this.requests)
    if (this.ownsTalentRoot) await rm(this.talentRoot, { recursive: true, force: true })
  }
}

async function readAll(stream: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of stream) {
    total += chunk.length
    if (total > maxBytes) throw new RangeError('请求超过体积上限')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function text(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() && value.length <= max && !/[\r\n\0]/.test(value) ? value : null
}

/* 沙箱只能提交共享契约里的参数；不接受 SQL、表名、路径或自定义时限 */
function talentArgs(command: TalentCommand, call: { args?: unknown; request?: unknown }): string[] | null {
  if (command === 'resolve') {
    const args = call.args
    if (!Array.isArray(args) || args.length !== 4 || args[0] !== '--kind' || args[2] !== '--name') return null
    const kind = text(args[1], 16)
    const name = text(args[3], 120)
    if (!kind || !name || !['region', 'industry', 'role'].includes(kind)) return null
    return ['resolve', '--kind', kind, '--name', name]
  }
  if (!call.request || typeof call.request !== 'object' || Array.isArray(call.request)) return null
  if (JSON.stringify(call.request).length > MAX_REQUEST_JSON_BYTES) return null
  return [command, '--request', 'request.json']
}

/* 单次取数的时限取请求自己的预算，上限与共享契约相同；网关再留出落盘的余量 */
function talentTimeout(request: unknown): number {
  const deadline = (request as { execution?: { deadlineMs?: unknown } })?.execution?.deadlineMs
  const budget = typeof deadline === 'number' && Number.isFinite(deadline) ? Math.min(Math.max(deadline, 1000), 360_000) : 240_000
  return budget + 60_000
}

async function runCli(cli: string, args: string[], cwd: string, stateDir: string, timeoutMs: number, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<{ stdout: string; exitCode: number | null; timedOut?: boolean; spawnError?: boolean }>((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], { cwd, env: { ...process.env, TALENT_QUERY_STATE_DIR: stateDir }, stdio: ['ignore', 'pipe', 'pipe'] })
    const abort = () => { child.kill('SIGKILL') }
    signal.addEventListener('abort', abort, { once: true })
    const out: Buffer[] = []
    let bytes = 0
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, timeoutMs)
    child.stdout.on('data', (chunk: Buffer) => {
      bytes += chunk.length
      if (bytes <= MAX_STDOUT_BYTES) out.push(chunk)
    })
    // stderr 可能带着数据库客户端的输出，只在本地消费，不返回沙箱也不进审计
    child.stderr.on('data', () => undefined)
    child.stdout.on('error', () => undefined)
    child.stderr.on('error', () => undefined)
    child.once('error', () => {
      clearTimeout(timer)
      resolve({ stdout: '', exitCode: null, spawnError: true })
    })
    child.once('close', (exitCode) => {
      signal.removeEventListener('abort', abort)
      clearTimeout(timer)
      resolve({ stdout: bytes > MAX_STDOUT_BYTES ? '' : Buffer.concat(out).toString('utf8'), exitCode, ...(timedOut ? { timedOut: true } : {}) })
    })
  })
}

async function collectArtifacts(root: string) {
  const files: { path: string; mode: number; data: string }[] = []
  const walk = async (folder: string, prefix: string) => {
    for (const name of (await readdir(folder)).sort()) {
      const file = join(folder, name)
      const path = `${prefix}${name}`
      const info = await stat(file)
      if (info.isDirectory()) await walk(file, `${path}/`)
      else if (info.isFile()) files.push({ path, mode: info.mode & 0o777, data: (await readFile(file)).toString('base64') })
    }
  }
  const data = join(root, 'data')
  if (await stat(data).catch(() => null)) await walk(data, 'data/')
  return files
}

/* 从共享工具的摘要里取出能证明这次读取方式的字段；不含 SQL、不含行数据 */
function summarize(stdout: string): Record<string, unknown> {
  try {
    const value = JSON.parse(stdout)
    if (value?.schema === 'talent-error/1') {
      return { resultStatus: value.status, errorCodes: (value.errors ?? []).map((error: { code?: string }) => error.code) }
    }
    return {
      resultStatus: value.status,
      resultSchema: value.schema,
      requestId: value.requestId ?? value.artifacts?.result?.split('/')[1],
      freshness: value.freshness?.mode,
      dataReadAt: value.freshness?.dataReadAt,
      queryCount: value.execution?.queryCount,
    }
  } catch {
    return { parsed: false }
  }
}

export { TALENT_COMMANDS }

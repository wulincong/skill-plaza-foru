/* 通用执行器：在 runsc 沙箱里按受信技能声明完成一次执行。
   回合输入 → 宿主网关授权 → runsc 沙箱 → 桥接 → 通路探测 → Pi 回合（至多一次有界补发）
   → 停写并冻结 → 留存（记录与 delivery.json 成品）→ 销毁 → 回读。
   这里没有按技能名的分支：装哪些技能与扩展、能拿哪些能力、停在哪个安全点、留存什么，全部来自技能登记（SkillSpec）。
   任一步失败都先留存已取得的阶段成果，再销毁沙箱并写下失败回执；
   长期凭据只出现在网关与共享查询工具内部，不进入沙箱，也不进入运行记录。
   这里不安装任何进程级处理：是否运行、何时撤销由调用方（CLI 入口或任务 Worker）决定并通过 signal 传达。 */

import { ExecutionTracker } from '../../web/server/lib/execution.ts'
import type { ExecutionStep } from '../../web/shared/execution.ts'
import { prepareMaterials, type Context } from './materials.ts'
import { randomBytes } from 'node:crypto'
import { chmod, copyFile, mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'
import { projectQuestion, projectIndustryReply } from '../../web/server/lib/chatQuestion.ts'
import { reportScopeQuestion } from '../../web/server/lib/reportFollowThrough.ts'
import { validateCompleteHtmlReport } from '../../web/server/lib/htmlReport.ts'
import { HTML_REPORT_CONTRACTS } from '../../web/server/lib/skills.ts'
import type { DeliveryManifest } from '../../web/server/lib/delivery.ts'
import { openBridge, relayUrl, type Bridge } from './bridge.ts'
import { restoreCheckpoint, saveCheckpoint, type CheckpointOwner, type CheckpointRef } from './checkpoint.ts'
import { collectDelivery, collectRecords, verifyStored, type StoredFile } from './collect.ts'
import { isNotFound } from './docker.ts'
import { SandboxError, errorMessage } from './errors.ts'
import { Gateway, type GatewayAuditEntry, type GatewayLimits } from './gateway.ts'
import type { RpcEvent } from './pi-rpc.ts'
import {
  acceptsOf,
  atSafePoint,
  checkpointShape,
  followUpOf,
  grantOf,
  launchEnv,
  promptOf,
  seedsOf,
  workflowStatus,
  type SkillSpec,
  type TurnContext,
  type TurnState,
} from './skill-registry.ts'
import { loadImageLock, SandboxWorker, type SandboxHandle } from './sandbox.ts'
import { readModelSettings, modelRoute } from './settings.ts'
import { assertRunId, type SandboxLimits } from './spec.ts'
import { readTar } from './tar.ts'

export const DEFAULT_STORE = join(homedir(), '.local/state/plaza-sandbox-v2')
/* 检查点副本在沙箱里的只读挂载点；启动清单告诉容器里的启动器装哪些技能、扩展与提示 */
export const CHECKPOINT_TARGET = '/input/checkpoint'
export const LAUNCH_TARGET = '/input/launch.json'
export const LAUNCH_SCHEMA = 'plaza-sandbox-launch/1'
/* 网关只放行这一个模型；启动清单把它交给容器里的启动器 */
export const MODEL = 'youcai/youcai'
const MAX_DELIVERY_JSON_BYTES = 64 * 1024

export interface RunOptions {
  /* 受信技能登记里的一条 */
  spec: SkillSpec
  model?: string
  context?: Context
  requestText: string
  /* 缺省由本次运行生成。任务 Worker 传入已登记到任务库的 runId，容器标签与任务尝试一一对应 */
  runId?: string
  store?: string
  limits?: Partial<SandboxLimits>
  gatewayLimits?: Partial<GatewayLimits>
  socketPath?: string
  /* 调用方撤销本次执行：立即吊销网关授权，停止并回收沙箱，不保留阶段成果 */
  signal?: AbortSignal
  /* 阶段与工具进度：只有阶段名、计数和工具名，没有工具输出与消息正文 */
  onProgress?: (update: RunProgress) => void
  /* 任务归属：检查点与网关授权绑定到它；CLI 直接运行时可以不带 */
  owner?: { ownerId: string; taskId: string; attemptId: string }
  /* 暂停：requested 返回 true 时，在声明指定的安全点让 Pi 停下，停写冻结后把会话与工作文件存为检查点 */
  pause?: { requested: () => boolean }
  /* 续跑：从检查点开始，沿用首轮写进工作区的回合输入，网关不再放行任何取数 */
  resume?: { checkpoint: CheckpointRef; inputs: Record<string, string> }
}

export type RunProgress =
  | { type: 'execution'; index: number; step: ExecutionStep }
  | { type: 'phase'; phase: string }
  | { type: 'sandbox'; runtime: string; user: string; image: string }
  | { type: 'tool'; tool: string; isError: boolean; status?: string }

/* delivered：成品已登记；answered：技能不要求成品，答复在最终文本里；aborted：调用方撤销了本次执行；
   paused：在安全点停下并存了检查点；incomplete：回合结束但没有成品；timeout：回合没有结束 */
export type RunOutcome = 'delivered' | 'answered' | 'incomplete' | 'timeout' | 'failed' | 'aborted' | 'paused'

class RunAborted extends Error {
  constructor() {
    super('本次执行已被调用方撤销')
  }
}

export interface SandboxFacts {
  containerId: string
  runtime: string
  user: string
  readonlyRootfs: boolean
  networks: string[]
  mounts: string[]
  shmBytes: number
  limits: SandboxLimits
  piExitStatus: number | null
  result: { outcome: string; exitCode: number | null; durationMs: number; reclaimed: { containers: number; volumes: number } } | null
}

export interface RunResult {
  skill: string
  runId: string
  outcome: RunOutcome
  /* 走到哪一步 */
  phase: string
  errors: string[]
  startedAt: string
  finishedAt: string
  storeDir: string
  image: { id: string; tag: string; piVersion: string }
  model: { provider: string; modelId: string; endpointSource: string; thinking: string; actionThinking: string }
  requestText: string
  prompt: string
  sandbox: SandboxFacts | null
  attestation: { uid: string; kernel: string; nodeVersion: string } | null
  session: { sessionId: string; sessionFile: string } | null
  probes: Record<string, string>
  turn: { settled: boolean; reason: string | null; finalText: string; toolCalls: number; failedToolCalls: number; toolsByName: Record<string, number> }
  gateway: { modelRequests: number; talentQueries: number; talent: Record<string, unknown>[]; rejected: number; web: number; knowledge: number }
  delivery: { id: string; directory: string; bytes: number; files: number; web: number; downloads: number } | null
  recordFiles: string[]
  readback: { files: number; bytes: number; mismatches: string[] } | null
  timingsMs: Record<string, number>
  /* paused：在安全点保存的检查点 */
  checkpoint: CheckpointRef | null
  /* 写进沙箱工作区的回合输入原文。续跑原样沿用，任务库把它们保存下来 */
  inputs: Record<string, string>
  /* 其中技能声明的输入文件（没有声明时是平台的 task-input.json）；公众号报告沿用这个字段名 */
  turnInput: string
  /* 这次执行是否从检查点续跑 */
  resumed: boolean
}

/* 事件只留取证需要的字段，不保存工具输出与消息正文 */
function compact(event: RpcEvent): RpcEvent {
  const type = String(event.type ?? '')
  if (type === 'tool_execution_end') return { type, toolName: event.toolName, isError: Boolean(event.isError) }
  if (type === 'message_end') {
    const message = (event.message ?? {}) as Record<string, unknown>
    const content = Array.isArray(message.content) ? (message.content as { type?: string; name?: string }[]) : []
    return { type, role: message.role, usage: message.usage, blocks: content.map((block) => block?.type + (block?.name ? `:${block.name}` : '')) }
  }
  if (type === 'agent_end') return { type, usage: event.usage }
  if (type === 'auto_retry_end') return { type, success: event.success }
  if (type === 'extension_ui_request') return { type, method: event.method }
  if (type === 'extension_error') return { type, error: String(event.error).slice(0, 500) }
  return { type }
}

/* 单个路径下有没有普通文件。导出空目录得到的归档只有目录条目。 */
async function present(handle: SandboxHandle, path: string): Promise<boolean> {
  const archive = await handle.exportWork(path).catch((error) => {
    if (isNotFound(error)) return null
    throw error
  })
  return archive !== null && readTar(archive).some((entry) => entry.type === 'file')
}

/* 声明里带一段通配的记录路径（例如任务数据子目录里的 result.json）：列出上一级目录，按模式挑出实际存在的路径 */
async function expand(handle: SandboxHandle, pattern: string): Promise<string[]> {
  const parts = pattern.split('/')
  const index = parts.findIndex((part) => part.includes('*'))
  const base = parts.slice(0, index)
  const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const matcher = new RegExp(`^${base.at(-1)}/${parts.slice(index).map((part) => escaped(part).replace(/\\\*/g, '[^/]*')).join('/')}$`)
  const names = await handle.listWork(base.join('/')).catch(() => [] as string[])
  return names.filter((name) => matcher.test(name)).map((name) => [...base.slice(0, -1), name].join('/'))
}

/* 没有自带交付规则的技能：成品清单就是工作区根目录的 delivery.json */
async function workspaceManifest(handle: SandboxHandle): Promise<DeliveryManifest | undefined> {
  const data = await handle.readWorkFile('delivery.json')
  if (!data) return undefined
  if (data.length > MAX_DELIVERY_JSON_BYTES) throw new SandboxError('VERIFY_FAILED', 'delivery.json 超过 64KB')
  let value: unknown
  try {
    value = JSON.parse(data.toString('utf8'))
  } catch {
    throw new SandboxError('VERIFY_FAILED', 'delivery.json 不是合法 JSON')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SandboxError('VERIFY_FAILED', 'delivery.json 必须是对象')
  return value as DeliveryManifest
}

/* 续跑时沿用最初那次执行的开始时间：回合输入里带着它，技能据此判断数据与构建是否属于本轮 */
function originalStart(inputs: Record<string, string>): number | null {
  for (const content of Object.values(inputs)) {
    try {
      const startedAt = (JSON.parse(content) as { startedAt?: unknown } | null)?.startedAt
      if (Number.isFinite(startedAt)) return Number(startedAt)
    } catch {
      /* 这份输入不是带时间戳的 JSON，看下一份 */
    }
  }
  return null
}

export async function runSkill(options: RunOptions): Promise<RunResult> {
  const spec = options.spec
  const requestText = options.requestText.trim()
  if (!acceptsOf(spec, requestText) && !(spec.id === 'wechat-report' && options.context?.history.some(turn => !turn.skill || turn.skill === spec.id))) throw new Error(`这段任务内容没有被识别为一次 ${spec.name} 任务`)
  const now = new Date()
  const runId = options.runId === undefined ? `run-${now.getTime().toString(36)}-${randomBytes(3).toString('hex')}` : assertRunId(options.runId)
  const store = options.store ?? DEFAULT_STORE
  const runDir = join(store, 'runs', runId)
  const inputDir = join(runDir, 'input')
  const recordsDir = join(runDir, 'records')
  const deliveries = join(store, 'deliveries')
  await mkdir(inputDir, { recursive: true, mode: 0o700 })
  await mkdir(recordsDir, { recursive: true, mode: 0o700 })
  await mkdir(deliveries, { recursive: true, mode: 0o700 })

  const errors: string[] = []
  const events: string[] = []
  const timings: Record<string, number> = {}
  const collected: StoredFile[] = []
  let phase = 'prepare'
  let clock = Date.now()
  const lap = (name: string) => {
    timings[name] = Date.now() - clock
    clock = Date.now()
  }
  const signal = options.signal ?? new AbortController().signal
  const progress = (update: RunProgress) => {
    try {
      options.onProgress?.(update)
    } catch {
      /* 进度回调的异常不影响执行 */
    }
  }
  const enter = (next: string) => {
    phase = next
    result.phase = next
    progress({ type: 'phase', phase: next })
  }
  /* 等待期间被撤销就立即离开；被丢下的等待不能再影响收尾 */
  const abortable = <T>(promise: Promise<T>): Promise<T> => new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new RunAborted())
    if (signal.aborted) return onAbort()
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
  const result: RunResult = {
    skill: spec.id,
    runId,
    outcome: 'failed',
    phase,
    errors,
    startedAt: now.toISOString(),
    finishedAt: '',
    storeDir: runDir,
    image: { id: '', tag: '', piVersion: '' },
    model: { provider: 'youcai', modelId: 'youcai', endpointSource: '', thinking: '', actionThinking: '' },
    requestText,
    prompt: '',
    sandbox: null,
    attestation: null,
    session: null,
    probes: {},
    turn: { settled: false, reason: null, finalText: '', toolCalls: 0, failedToolCalls: 0, toolsByName: {} },
    gateway: { modelRequests: 0, talentQueries: 0, talent: [], rejected: 0, web: 0, knowledge: 0 },
    delivery: null,
    recordFiles: [],
    readback: null,
    timingsMs: timings,
    checkpoint: null,
    inputs: {},
    turnInput: '',
    resumed: Boolean(options.resume),
  }
  const turn = result.turn
  progress({ type: 'phase', phase })

  /* 1. 模型设置、回合输入与首轮提示 */
  const settings = await readModelSettings(process.env, options.model)
  const route = await modelRoute(settings, options.model)
  const thinking = spec.thinking === 'report' ? settings.reportThinking : settings.thinking
  result.model = { provider: route.provider, modelId: route.modelId, endpointSource: route.provider === 'youcai' ? settings.endpointSource : 'platform', thinking, actionThinking: settings.actionThinking }
  const owner = options.owner ?? { ownerId: '', taskId: '', attemptId: '' }
  const ctx: TurnContext = { runId, taskId: owner.taskId || null, attemptId: owner.attemptId || null, ownerId: owner.ownerId, skill: spec.id, requestText, startedAt: now.getTime(), resumed: Boolean(options.resume) }
  /* 续跑只用任务库里的东西：首轮写进工作区的输入原样重写，所以其中的开始时间不变，数据不会被判定过期而重新取数 */
  result.inputs = options.resume ? { ...options.resume.inputs } : seedsOf(spec, ctx)
  if (!options.resume && spec.hooks.prepare) {
    for (const [name, content] of Object.entries(await spec.hooks.prepare(ctx))) {
      if (name !== '.learning-request.json' || Buffer.byteLength(content) > 1024 * 1024) throw Error('无效的平台课程目录')
      result.inputs[name] = content
    }
  }
  const context = options.context ?? {history:[]}
  const material = await prepareMaterials(context, spec.id, store, inputDir, signal)
  if (!options.resume) for (const name of ['program-input.json','course-input.json','industry-report-input.json']) {
    if (!result.inputs[name]) continue
    const seed = JSON.parse(result.inputs[name])
    seed.earlierMessages = context.history.map(item => item.message)
    seed.uploads = context.attachments?.map(file => 'uploads/'+file.name) ?? []
    result.inputs[name] = JSON.stringify(seed)
  }
  if (options.resume) ctx.startedAt = originalStart(result.inputs) ?? ctx.startedAt
  const primary = spec.declaration.input ?? 'task-input.json'
  result.turnInput = result.inputs[primary] ?? Object.values(result.inputs)[0] ?? ''
  result.prompt = promptOf(spec, ctx)
  const htmlContract = HTML_REPORT_CONTRACTS[spec.id]
  if (htmlContract) result.prompt += '\n正式报告请遵守以下交付要求。' + htmlContract.userReportContract + htmlContract.fileProtocol
  if (material.notes && !options.resume) result.prompt += '\n\n以下为本轮补充上下文，当前请求以上文为准。\n' + material.notes
  if (spec.deliveryRequired && spec.id !== 'wechat-report') result.prompt += '\n如果本轮需要等用户补充材料或做决策，以【待补充】开头并简要提问。不输出工作路径或工具过程。'
  const launchEnvirons = launchEnv(spec, ctx, settings)
  for (const [name, content] of Object.entries(result.inputs)) {
    const file = join(inputDir, name)
    await writeFile(file, content, { mode: 0o600 })
    // 宿主父目录为 0700。单独挂入容器的文件须能由固定的 UID 65532 读取。
    await chmod(file, 0o444)
    await copyFile(file, join(recordsDir, name))
  }
  const launchFile = join(inputDir, 'launch', 'launch.json')
  await mkdir(dirname(launchFile), { recursive: true, mode: 0o700 })
  await writeFile(launchFile, `${JSON.stringify({ schema: LAUNCH_SCHEMA, model: route.provider + "/" + route.modelId, ...spec.launch, env: launchEnvirons })}\n`, { mode: 0o600 })
  await chmod(launchFile, 0o444)
  await copyFile(launchFile, join(recordsDir, 'launch.json'))
  lap('prepare')

  /* 2. 宿主网关：本次运行的短期授权。能力、取数范围与额度都来自技能登记 */
  const grant = grantOf(spec, ctx)
  const gateway = new Gateway({
    model: route,
    /* 续跑时取数额度为零：数据已在检查点里，不再访问岗位库 */
    limits: options.resume ? { ...grant.gatewayLimits, ...options.gatewayLimits, talentQueries: 0, talentPlans: 0, talentResolves: 0 } : { ...grant.gatewayLimits, ...options.gatewayLimits },
    talentRoot: join(runDir, 'gateway', 'talent'),
  })
  await gateway.listen()
  const authorized = gateway.authorize(runId, grant.scope, grant.capabilities)

  const limits = { ...spec.limits, ...options.limits }
  let sandbox: SandboxHandle | null = null
  let bridge: Bridge | null = null
  let frozen = false
  let worker: SandboxWorker | null = null

  /* 停止写入：关闭 Pi 的 stdin 等它自行退出，容器由入口脚本保活，随后把整个容器冻结 */
  const quiesce = async (waitMs: number) => {
    if (!sandbox) return
    if (sandbox.rpc.isOpen) sandbox.rpc.end()
    const exited = await sandbox.waitForPiExit(waitMs)
    if (result.sandbox) result.sandbox.piExitStatus = exited.exitStatus
    if (exited.exitStatus !== 0) errors.push('Pi 未确认正常退出，本轮仅保留诊断记录')
    await sandbox.freeze()
    frozen = true
    lap('quiesce')
  }

  /* 留存：冻结视图里先保存会话与技能声明的记录；有交付清单时再导出交付物 */
  const collect = async () => {
    if (!sandbox) return
    const paths: string[] = []
    for (const pattern of spec.records) {
      const record = pattern.replace('{{runId}}', runId)
      if (record.includes('*')) paths.push(...(await expand(sandbox, record)))
      else if (await present(sandbox, record)) paths.push(record)
    }
    collected.push(...await collectRecords(sandbox, recordsDir, [...new Set(paths)]))
    result.recordFiles = collected.map((file) => relative(recordsDir, file.path))
    if (result.sandbox?.piExitStatus !== 0 || !turn.settled) return
    const manifest = spec.hooks.delivery ? await spec.hooks.delivery(recordsDir, { startedAt: ctx.startedAt }) : await workspaceManifest(sandbox)
    if (!manifest) return
    const delivery = await collectDelivery(sandbox, deliveries, manifest, spec.hooks.verify ? (staging) => spec.hooks.verify!(staging, recordsDir, manifest) : undefined)
    result.delivery = { id: delivery.id, directory: delivery.directory, bytes: delivery.bytes, files: delivery.files.length, web: manifest.web?.length ?? 0, downloads: manifest.files?.length ?? 0 }
    collected.push(...delivery.files)
    lap('collect')
  }

  try {
    /* 3. runsc 沙箱：按登记的业务镜像启动，只挂只读的启动清单、回合输入与可写的 /work */
    enter('sandbox-start')
    const image = await loadImageLock(spec.imageFile)
    result.image = { id: image.id, tag: image.tag, piVersion: image.piVersion }
    /* 续跑：核对检查点的归属、摘要与每个文件，复制出一份只读副本挂进新容器 */
    let restored: { directory: string; session: { sessionId: string; sessionFile: string }; roots: string[] } | null = null
    const ref = options.resume?.checkpoint
    const checkpointOwner: CheckpointOwner = { ...options.owner!, image: image.id }
    if (ref) {
      enter('restore')
      if (!options.owner) throw new Error('恢复检查点必须提供任务所有者')
      restored = await restoreCheckpoint(store, { ...options.owner, image: image.id }, ref, inputDir)
      lap('restore')
    }
    worker = new SandboxWorker({ image, inputsRoot: inputDir, socketPath: options.socketPath })
    sandbox = await worker.start({
      runId,
      inputs: [
        ...material.mounts,
        { hostPath: launchFile, target: LAUNCH_TARGET },
        ...Object.keys(result.inputs).sort().map((name) => ({ hostPath: join(inputDir, name), target: `/work/${name}` })),
        ...(restored ? [{ hostPath: restored.directory, target: CHECKPOINT_TARGET }] : []),
      ],
      limits,
      shmBytes: spec.shmBytes,
      env: { PLAZA_SKILL: spec.id, PLAZA_THINKING: thinking, PLAZA_GATEWAY_URL: relayUrl },
    })
    const live = sandbox
    result.attestation = live.attestation
    result.session = live.session
    const running = await worker.docker.inspectContainer(live.containerId)
    result.sandbox = {
      containerId: live.containerId,
      runtime: running.HostConfig.Runtime,
      user: running.Config.User,
      readonlyRootfs: running.HostConfig.ReadonlyRootfs,
      networks: Object.keys(running.NetworkSettings.Networks),
      mounts: running.Mounts.map((mount) => `${mount.Type}:${mount.Type === 'volume' ? mount.Name : basename(mount.Source)}→${mount.Destination}:${mount.RW ? 'rw' : 'ro'}`).sort(),
      shmBytes: running.HostConfig.ShmSize,
      limits,
      piExitStatus: null,
      result: null,
    }
    progress({ type: 'sandbox', runtime: result.sandbox.runtime, user: result.sandbox.user, image: image.id })
    lap('sandbox-start')
    if (material.mounts.length) {
      const staged = await live.bash('cp -R /input/materials/. /work/ && find /work -mindepth 1 -maxdepth 1 -type d -exec chmod -R u+rwX {} +', { excludeFromContext:true })
      if (staged.exitCode !== 0) throw Error('附件复制失败')
    }
    if (restored) {
      /* 把检查点副本放进可写的工作区，再让 Pi 切到原来的会话，并核对会话编号 */
      enter('restore-session')
      const writable = restored.roots.map((root) => `/work/${root}`).join(' ')
      const copy = await live.bash(`cp -R /input/checkpoint/. /work/ && chmod -R u+rwX ${writable}`, { excludeFromContext: true })
      if (copy.exitCode !== 0) throw new Error('检查点副本无法复制进工作区')
      const switched = await live.rpc.request({ type: 'switch_session', sessionPath: restored.session.sessionFile }, { timeoutMs: 30_000 }) as { cancelled?: boolean }
      if (switched?.cancelled) throw new Error('Pi 没有切换到检查点里的会话')
      const state = await live.rpc.request({ type: 'get_state' }, { timeoutMs: 30_000 }) as { sessionId?: string }
      if (state.sessionId !== restored.session.sessionId) throw new Error('恢复后的 Pi 会话与检查点不符')
      live.session = { sessionId: restored.session.sessionId, sessionFile: restored.session.sessionFile }
      result.session = live.session
      lap('restore-session')
    }
    /* 安全点由技能声明：指定的工具正常结束、业务状态与命令都符合时，让 Pi 停下，恢复后从工作区文件续上 */
    let pauseHit = false
    let askedUser = false
    let lastStopReason = ''
    const commands = new Map<string, string>()
    const statuses = new Map<string, string>()
    const execution = new ExecutionTracker()
    live.onEvent((event) => {
      // Project before dropping token deltas. The tracker only emits timing
      // boundaries, public narration and tool lifecycle, never raw RPC data.
      const step = execution.accept(event, Date.now())
      if (step) progress({ type:'execution', index:execution.steps.indexOf(step), step })
      // A long report can emit tens of thousands of token deltas before its final usage event.
      if (event.type !== 'message_update' && events.length < 20000) events.push(JSON.stringify(compact(event)))
      if (event.type === 'message_end') {
        const message = event.message as {role?:string;stopReason?:string} | undefined
        if (message?.role === 'assistant') lastStopReason = message.stopReason ?? ''
      }
      if (event.type === 'extension_ui_request' && ['confirm', 'input', 'select', 'editor'].includes(String(event.method))) askedUser = true
      if (event.type === 'tool_execution_start') {
        const command = (event.args as { command?: unknown } | undefined)?.command
        if (typeof command === 'string') commands.set(String(event.toolCallId), command.slice(0, 8000))
      }
      if (event.type === 'tool_execution_end') {
        turn.toolCalls++
        if (event.isError) turn.failedToolCalls++
        const name = String(event.toolName ?? '?')
        turn.toolsByName[name] = (turn.toolsByName[name] ?? 0) + 1
        const status = workflowStatus(event)
        statuses.set(name, status)
        const command = commands.get(String(event.toolCallId)) ?? null
        commands.delete(String(event.toolCallId))
        progress({ type: 'tool', tool: name, isError: Boolean(event.isError), ...(status ? { status } : {}) })
        if (!pauseHit && options.pause?.requested() && atSafePoint(spec, { toolName: name, isError: Boolean(event.isError), status, command })) {
          pauseHit = true
          void live.rpc.request({ type: 'abort' }, { timeoutMs: 20_000 }).catch(() => undefined)
        }
      }
    })

    /* 4. 桥接：沙箱里的回环中继经 Worker 接到网关 */
    enter('bridge')
    bridge = await openBridge(live, gateway, authorized)
    lap('bridge')
    if (signal.aborted) throw new RunAborted()

    /* 5. 通路探测：经沙箱内的回环地址访问网关的模型列表，不消耗模型调用 */
    enter('probe')
    const probe = async (label: string, url: string) => {
      const reply = await live.bash(`node -e 'fetch(process.argv[1],{signal:AbortSignal.timeout(12000)}).then(async r=>console.log(r.status+":"+await r.text())).catch(e=>console.log("ERR "+(e.cause?.code??e.name)))' '${url}'`, { excludeFromContext: true, timeoutMs: 30_000 })
      result.probes[label] = reply.output.trim().slice(0, 200)
    }
    await probe('gateway-models', `${relayUrl}/models`)
    await probe('host-backend', 'http://127.0.0.1:8767/api/health')
    await probe('public-internet', 'http://1.1.1.1/')
    result.probes.interfaces = (await live.bash("awk -F: 'NR>2{gsub(/ /,\"\",$1); printf \"%s,\", $1}' /proc/net/dev", { excludeFromContext: true })).output.trim()
    if (!result.probes['gateway-models']?.startsWith('200:') || !result.probes['gateway-models'].includes(JSON.stringify(route.modelId))) {
      throw new Error(`沙箱经网关取不到已授权的模型：${result.probes['gateway-models']}`)
    }
    lap('probe')

    /* 6. 回合：真实模型经网关驱动技能的工具 */
    enter('turn')
    const deadline = now.getTime() + limits.maxDurationSec * 1000 - 30_000
    const promptPi = async (message: string) => {
      if (signal.aborted) throw new RunAborted()
      let timer: NodeJS.Timeout | undefined
      let unsubscribe = () => {}
      const settled = new Promise<{ settled: boolean; reason: string | null }>((resolve) => {
        unsubscribe = live.onEvent((event) => {
          if (event.type === 'agent_settled') resolve({ settled: true, reason: null })
        })
        timer = setTimeout(() => resolve({ settled: false, reason: '等待回合结束超时' }), Math.max(0, deadline - Date.now()))
        void live.rpc.closed.then((reason) => resolve({ settled: false, reason: `Pi 的输出流结束：${reason}` }))
      })
      try {
        await abortable(live.rpc.request({ type: 'prompt', message }, { timeoutMs: 120_000 }))
        const end = await abortable(settled)
        turn.settled = end.settled
        turn.reason = end.reason
        if (live.rpc.isOpen) {
          const last = await abortable(live.rpc.request({ type: 'get_last_assistant_text' }, { timeoutMs: 30_000 })).catch(() => null)
          turn.finalText = String(last?.text ?? '').slice(0, 24000)
        }
      } finally {
        clearTimeout(timer)
        unsubscribe()
      }
    }
    await promptPi(result.prompt)
    if (lastStopReason === 'length' && turn.settled && !pauseHit && !askedUser && Date.now() < deadline) {
      events.push(JSON.stringify({ type:'follow_through', reason:'length' }))
      if (spec.deliveryRequired) {
        await promptPi('上次输出因长度限制中断。先检查已经写入的文件，复用已完成的工作，分段写入未完成的内容。每个工具调用只处理一个小节，不重复取数。完成原任务并核对交付。')
      } else {
        // A text answer can exhaust the entire output budget before any visible text.
        // Reserve the one bounded retry for the answer, in the same Pi session.
        await abortable(live.rpc.request({ type:'set_thinking_level', level:'off' }, { timeoutMs: 10_000 }))
        await promptPi('上次达到单次输出上限。复用本轮已核对的材料和工具结果，直接给出精简、独立可读的完整回答。优先回答用户最关心的问题，保留原文证据与可操作的建议。无需重新查找已有的材料。')
        if (lastStopReason === 'length' && turn.settled) {
          turn.reason = 'output_limit'
          turn.finalText = ''
        }
      }
    }
    // 技能侧可以规定一次有界补发：回合以计划收尾、没有成品也没有待答问题时，沿用当前会话再发一次指令
    const state: TurnState = {
      runId,
      requestText,
      turn,
      statusOf: (tool) => statuses.get(tool) ?? '',
      askedUser: () => askedUser,
      talentRequested: () => gateway.auditFor(runId).some((entry) => entry.kind === 'talent'),
      resumed: Boolean(options.resume),
      pauseHit,
    }
    if (!options.resume && !pauseHit && live.rpc.isOpen && Date.now() < deadline) {
      const extra = followUpOf(spec, state)
      if (extra) {
        events.push(JSON.stringify({ type: 'follow_through', reason: extra.reason }))
        await promptPi(extra.prompt)
      }
    }
    lap('turn')

    if (!pauseHit && spec.records.includes('report.html') && turn.settled) {
      const contract = htmlContract
      const report = await live.readWorkFile('report.html')
      if (report && contract && Date.now() < deadline) {
        const html = report.toString('utf8')
        const errors = validateCompleteHtmlReport(html, contract).errors
        if (!contract.sections.every(title => html.includes(title))) errors.push('请按约定补齐 h2 章节 ' + contract.sections.join('、'))
        if (errors.length) await promptPi('交付前检查未通过，请只修复 report.html 中这些问题，保持已核数据不变。修复后只回答“报告已生成，请点击查看。”' + errors.join('；'))
      }
      const copy = await live.bash('if test -f report.html; then mkdir report-site && cp report.html report-site/index.html; fi', { excludeFromContext: true })
      if (copy.exitCode !== 0) throw Error('报告目录准备失败')
    }
    if (pauseHit) {
      /* 7a. 暂停：Pi 已在安全点停下。等它正常退出后冻结，把会话与工作文件存为检查点；沙箱在下一步回收 */
      enter('quiesce')
      await quiesce(30_000)
      if (result.sandbox?.piExitStatus !== 0 || !live.session) throw new Error('Pi 没有在安全点正常退出，不能保存检查点')
      enter('checkpoint')
      result.checkpoint = await saveCheckpoint(store, checkpointOwner, live.session, live, checkpointShape(spec))
      result.outcome = 'paused'
      enter('paused')
    } else {
      /* 7. 停止写入并留存 */
      enter('quiesce')
      await quiesce(90_000)
      enter('collect')
      await collect()
      enter('collected')
    }
  } catch (error) {
    if (error instanceof RunAborted) {
      /* 调用方撤销：授权当场失效，沙箱在下一步被停止并回收，不保留阶段成果 */
      result.outcome = 'aborted'
      errors.push(error.message)
      gateway.revoke(runId)
      enter('aborted')
    } else {
      errors.push(`${phase}：${errorMessage(error)}`)
      if (sandbox && !frozen) {
        /* 回合中途失败时，已写出的会话与技能记录仍然要留下来 */
        try {
          await quiesce(30_000)
          await collect()
        } catch (again) {
          errors.push(`留存：${errorMessage(again)}`)
        }
      }
    }
  }

  /* 8. 销毁：无论成败都回收容器与工作卷，再吊销授权 */
  if (!frozen && !sandbox && worker) await worker.reclaim(runId).catch((error: unknown) => errors.push(`回收：${errorMessage(error)}`))
  if (sandbox) {
    try {
      if (frozen) await sandbox.thaw()
      bridge?.stop()
      const ended = frozen ? await sandbox.terminate('collected') : await sandbox.terminate('aborted')
      if (result.sandbox) result.sandbox.result = { outcome: ended.outcome, exitCode: ended.exitCode, durationMs: ended.durationMs, reclaimed: ended.reclaimed }
    } catch (error) {
      errors.push(`销毁：${errorMessage(error)}`)
    }
  }
  gateway.revoke(runId)
  lap('destroy')
  /* 暂停只有在沙箱确实回收之后才算数：容器或工作卷还在就不能报告已暂停、不能让出名额 */
  if (result.outcome === 'paused' && !(result.sandbox?.result && result.sandbox.result.reclaimed.containers >= 1 && result.sandbox.result.reclaimed.volumes >= 1 && !errors.some((message) => message.startsWith('销毁')))) {
    errors.push('暂停后未能确认沙箱已回收')
    result.outcome = 'failed'
  }

  /* 9. 回读：容器销毁后逐个核对留存文件的字节 */
  const audit: GatewayAuditEntry[] = gateway.auditFor(runId)
  const talent: Record<string, unknown>[] = audit.filter((entry) => entry.kind === 'talent').map((entry) => ({ route: entry.route, status: entry.status, ms: entry.ms, ...(entry.detail ?? {}) }))
  const rejected = audit.filter(entry => entry.kind === 'model').at(-1)
  if (!turn.finalText && rejected && rejected.status >= 400) errors.push('模型服务请求失败 HTTP ' + rejected.status)
  result.gateway = {
    modelRequests: audit.filter((entry) => entry.kind === 'model' && entry.status === 200).length,
    talentQueries: talent.filter((entry) => entry.command === 'query' && entry.exitCode === 0).length,
    talent,
    rejected: audit.filter((entry) => entry.status >= 400).length,
    web: audit.filter((entry) => entry.kind === 'web' && entry.status === 200).length,
    knowledge: audit.filter((entry) => entry.kind === 'knowledge' && entry.status === 200).length,
  }
  await gateway.close().catch(() => undefined)
  if (collected.length) result.readback = await verifyStored(collected)

  const kept = result.readback?.mismatches.length === 0
  if (result.outcome !== 'aborted' && result.outcome !== 'paused') {
    if (errors.length) result.outcome = 'failed'
    else if (result.delivery && kept) result.outcome = 'delivered'
    else if (result.delivery) result.outcome = 'failed'
    else if (!turn.settled) result.outcome = 'timeout'
    else if (turn.finalText.trim() && (!spec.deliveryRequired ||
      (spec.id === 'career-guidance' && /(?:只|仅).{0,10}(?:一句|改写|简答|简短|答疑)|(?:不要|不用|不需要|无需).{0,6}报告/.test(requestText)) ||
      /^【待补充】\s*\S/.test(turn.finalText.trim()) || projectQuestion(turn.finalText).question ||
      (spec.id === 'industry-education-report' && projectIndustryReply(turn.finalText, true).waiting) ||
      (spec.id === 'wechat-report' && reportScopeQuestion(turn.finalText)))) result.outcome = 'answered'
    else result.outcome = 'incomplete'
  }
  result.finishedAt = new Date().toISOString()
  await writeFile(join(runDir, 'events.jsonl'), `${events.join('\n')}\n`, { mode: 0o600 })
  await writeFile(join(runDir, 'gateway-audit.json'), `${JSON.stringify(audit, null, 2)}\n`, { mode: 0o600 })
  await writeFile(join(runDir, 'run.json'), `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 })
  return result
}

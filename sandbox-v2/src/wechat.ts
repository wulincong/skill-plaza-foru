/* 第二步编排：一次真实的 wechat-report 运行。
   回合输入 → 宿主网关 → runsc 沙箱 → 桥接 → 通路探测 → Pi 回合 → 停写并冻结 → 留存 → 销毁 → 回读。
   任一步失败都先留存已取得的阶段成果，再销毁沙箱并写下失败回执；
   长期凭据只出现在网关与共享查询工具内部，不进入沙箱，也不进入运行记录。
   这里不安装任何进程级处理：是否运行、何时撤销由调用方（验收入口或任务 Worker）决定并通过 signal 传达。 */

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readWechatDelivery } from '../../web/server/lib/wechatDelivery.ts'
import { randomBytes } from 'node:crypto'
import { chmod, copyFile, mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { continuationMarker, needsReportFollowThrough, reportRevisionRequested, reportRuntimeHint, reportTurnIntent } from '../../web/server/lib/reportFollowThrough.ts'
import { openBridge, relayUrl, type Bridge } from './bridge.ts'
import { restoreWechatCheckpoint, saveWechatCheckpoint, type CheckpointRef } from './checkpoint.ts'
import { collectDelivery, collectRecords, verifyStored, type StoredFile } from './collect.ts'
import { isNotFound } from './docker.ts'
import { wechatScope } from './wechat-scope.ts'
import { errorMessage } from './errors.ts'
import { Gateway, type GatewayAuditEntry, type GatewayLimits } from './gateway.ts'
import type { RpcEvent } from './pi-rpc.ts'
import { loadImageLock, SandboxWorker, type SandboxHandle } from './sandbox.ts'
import { readReportModelSettings } from './settings.ts'
import { TURN_INPUT_TARGET, assertRunId, type SandboxLimits } from './spec.ts'
import { readTar } from './tar.ts'

export const WECHAT_IMAGE_LOCK_FILE = fileURLToPath(new URL('../wechat-image.lock.json', import.meta.url))
/* 技能在镜像里的安装目录，运行提示里的命令指向它 */
export const WECHAT_INSTALLED = '/opt/plaza/.agents/skills/wechat-report'
export const WECHAT_LIMITS: SandboxLimits = {
  cpus: 2,
  memoryMiB: 3072,
  pids: 640,
  tasks: 256,
  maxDurationSec: 1500,
  tmpMiB: 512,
  workMiB: 1024,
  workFiles: 20000,
}
/* Chromium 的共享内存 */
export const WECHAT_SHM_BYTES = 256 * 1024 * 1024
export const DEFAULT_STORE = join(homedir(), '.local/state/plaza-sandbox-v2')
export const ACCEPTANCE_REQUEST = '广东省人工智能产业人才需求，供高职院校专业负责人阅读'
/* 不属于公开交付、随运行留存的文件 */
const RECORD_FILES = [
  'report-tool-contract.jsonl',
  'wechat-report/plan.json',
  'wechat-report/report_data.json',
  'wechat-report/report_binding.json',
  'wechat-report/report_research.json',
  'wechat-report/output/report/manifest.json',
  'wechat-report/output/report/quality.json',
  'wechat-report/output/report/build_receipt.json',
]

export interface WechatRunOptions {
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
  onProgress?: (update: WechatProgress) => void
  /* 暂停：requested 返回 true 时，在下一个安全点（取证完成、或一个写作批次已入库而下一批次还没开始）
     让 Pi 停下，停写冻结后把会话与工作文件存为检查点。owner 把检查点绑定到任务与这次尝试 */
  pause?: { requested: () => boolean; owner: { ownerId: string; taskId: string; attemptId: string } }
  /* 续跑：从检查点开始，沿用原回合输入（startedAt 不变），网关不再放行任何取数 */
  resume?: { checkpoint: CheckpointRef; owner: { ownerId: string; taskId: string; attemptId: string }; turn: string }
}

export type WechatProgress =
  | { type: 'phase'; phase: string }
  | { type: 'sandbox'; runtime: string; user: string; image: string }
  | { type: 'tool'; tool: string; isError: boolean; status?: string }

/* delivered：成品已登记；aborted：调用方撤销了本次执行；paused：在安全点停下并存了检查点 */
export type WechatOutcome = 'delivered' | 'incomplete' | 'timeout' | 'failed' | 'aborted' | 'paused'

/* 检查点副本在沙箱里的只读挂载点 */
export const CHECKPOINT_TARGET = '/input/checkpoint'
/* 这三个工具正常结束时，若下一步是写作，就是一个可以停下的安全点 */
const SAFE_POINT_TOOLS = new Set(['report_next', 'report_submit', 'report_core'])
const workflowStatus = (event: RpcEvent): string => {
  const status = (event.result as { details?: { status?: unknown } } | undefined)?.details?.status
  return typeof status === 'string' ? status.slice(0, 64) : ''
}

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

export interface WechatRunResult {
  runId: string
  outcome: WechatOutcome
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
  gateway: { modelRequests: number; talentQueries: number; talent: Record<string, unknown>[]; rejected: number }
  delivery: { id: string; directory: string; bytes: number; files: number; web: number; downloads: number } | null
  recordFiles: string[]
  readback: { files: number; bytes: number; mismatches: string[] } | null
  timingsMs: Record<string, number>
  /* paused：在安全点保存的检查点 */
  checkpoint: CheckpointRef | null
  /* 写进沙箱的回合输入原文。续跑原样沿用，任务库把它保存下来 */
  turnInput: string
  /* 这次执行是否从检查点续跑 */
  resumed: boolean
}

/** 首次取数之前，模型有时只读取下一步就返回计划。后续写作、取数及人工决策沿用原处理。 */
export function shouldContinueReportCollection(requestText: string, turn: WechatRunResult['turn'], nextStatus: string, askedUser: boolean, hasTalentRequest: boolean): boolean {
  if (!turn.settled || nextStatus !== 'collection_required' || hasTalentRequest || turn.toolCalls === 0 ||
      turn.toolsByName.report_next !== turn.toolCalls || turn.failedToolCalls > 0) return false
  return needsReportFollowThrough({
    skill: 'wechat-report', request: requestText, answer: turn.finalText, hasDelivery: false, attempts: 0,
    hasQuestion: askedUser || /[？?]|请(?:您)?(?:确认|选择|补充|提供)/.test(turn.finalText),
  })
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

/* 单个普通文件的归档也只有一项，通过条目类型与空目录区分。 */
async function present(handle: SandboxHandle, path: string): Promise<boolean> {
  const archive = await handle.exportWork(path).catch((error) => {
    if (isNotFound(error)) return null
    throw error
  })
  return archive !== null && readTar(archive).some((entry) => entry.type === 'file')
}

export async function runWechatReport(options: WechatRunOptions): Promise<WechatRunResult> {
  const requestText = options.requestText.trim()
  const intent = reportTurnIntent(requestText, false, [])
  if (!intent.enabled) throw new Error('这段话没有被识别为一次报告请求')
  const startedAt = new Date()
  const runId = options.runId === undefined ? `wx-${startedAt.getTime().toString(36)}-${randomBytes(3).toString('hex')}` : assertRunId(options.runId)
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
  const progress = (update: WechatProgress) => {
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
  const result: WechatRunResult = {
    runId,
    outcome: 'failed',
    phase,
    errors,
    startedAt: startedAt.toISOString(),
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
    gateway: { modelRequests: 0, talentQueries: 0, talent: [], rejected: 0 },
    delivery: null,
    recordFiles: [],
    readback: null,
    timingsMs: timings,
    checkpoint: null,
    turnInput: '',
    resumed: Boolean(options.resume),
  }
  const turn = result.turn
  progress({ type: 'phase', phase })

  /* 1. 模型设置与回合输入 */
  const settings = await readReportModelSettings()
  result.model = { provider: 'youcai', modelId: 'youcai', endpointSource: settings.endpointSource, thinking: settings.thinking, actionThinking: settings.actionThinking }
  /* 续跑沿用原回合输入：数据是否过期、构建是否属于本轮都按它原来的 startedAt 判断，所以不会重新取数 */
  result.turnInput = options.resume
    ? `${options.resume.turn.trim()}\n`
    : `${JSON.stringify({
      schema: 'plaza-report-turn/1',
      runId,
      startedAt: startedAt.getTime(),
      enabled: true,
      revision: reportRevisionRequested(requestText),
      requestText: requestText.slice(0, 12000),
    })}\n`
  const originalTurn = JSON.parse(result.turnInput) as { schema?: string; startedAt?: number; requestText?: string }
  if (originalTurn.schema !== 'plaza-report-turn/1' || !Number.isFinite(originalTurn.startedAt)) throw new Error('回合输入不是 plaza-report-turn/1，无法开始或续跑')
  const turnFile = join(inputDir, 'report-turn.json')
  await writeFile(turnFile, result.turnInput, { mode: 0o600 })
  await copyFile(turnFile, join(recordsDir, 'report-turn.json'))
  // 宿主父目录为 0700。单独挂入容器的文件须能由固定的 UID 65532 读取。
  await chmod(turnFile, 0o444)
  result.prompt = options.resume
    ? `继续完成刚才同一个报告（${requestText}），已核对数据在本会话工作区。直接调用 report_next，完成当前写作批次和成图。`
    : `/skill:wechat-report ${requestText}${reportRuntimeHint(WECHAT_INSTALLED, '/work', false)}\nplan.json 可省略 execution。需要实时查询时使用 execution.freshness=live。`

  /* 2. 宿主网关：本次运行的短期授权。续跑时取数额度为零：数据已在检查点里，不再访问岗位库 */
  const gateway = new Gateway({
    model: { provider: 'youcai', modelId: 'youcai', upstream: settings.endpoint },
    limits: options.resume ? { ...options.gatewayLimits, talentQueries: 0, talentPlans: 0, talentResolves: 0 } : options.gatewayLimits,
    talentRoot: join(runDir, 'gateway', 'talent'),
  })
  await gateway.listen()
  const grant = gateway.authorize(runId, wechatScope(requestText))
  lap('prepare')

  const limits = { ...WECHAT_LIMITS, ...options.limits }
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

  /* 留存：冻结视图里先保存会话、取数与构建记录；有交付清单时再导出交付物 */
  const collect = async () => {
    if (!sandbox) return
    const paths: string[] = []
    for (const path of ['.pi-sessions', ...RECORD_FILES]) if (await present(sandbox, path)) paths.push(path)
    /* 查询工件逐个取：保留结果、清单与摘要，不带体积很大的内部 SQL 证据 */
    for (const name of await sandbox.listWork('wechat-report/data').catch(() => [])) {
      if (name.startsWith('data/tq-') && ['result.json', 'manifest.json', 'summary.md'].includes(basename(name))) paths.push(`wechat-report/${name}`)
    }
    collected.push(...await collectRecords(sandbox, recordsDir, paths))
    result.recordFiles = collected.map((file) => relative(recordsDir, file.path))
    if (result.sandbox?.piExitStatus !== 0 || !turn.settled) return
    const list = readWechatDelivery(recordsDir, originalTurn.startedAt!)
    if (!list) return
    const script = fileURLToPath(new URL('../bin/verify-wechat-files.py', import.meta.url))
    const delivery = await collectDelivery(sandbox, deliveries, list, async (staging) => {
      const output = join(staging, 'wechat-report/output/public')
      await promisify(execFile)('python3', ['-I', script, recordsDir, join(output, 'site'), join(output, 'report.zip')], {
        timeout: 30_000, maxBuffer: 64 * 1024,
      })
    })
    result.delivery = { id: delivery.id, directory: delivery.directory, bytes: delivery.bytes, files: delivery.files.length, web: list.web?.length ?? 0, downloads: list.files?.length ?? 0 }
    collected.push(...delivery.files)
    lap('collect')
  }

  try {
    /* 3. runsc 沙箱：业务镜像，只挂只读的回合输入与可写的 /work */
    enter('sandbox-start')
    const image = await loadImageLock(WECHAT_IMAGE_LOCK_FILE)
    result.image = { id: image.id, tag: image.tag, piVersion: image.piVersion }
    /* 续跑：核对检查点的归属、摘要与每个文件，复制出一份只读副本挂进新容器 */
    let restored: { directory: string; session: { sessionId: string; sessionFile: string } } | null = null
    if (options.resume) {
      enter('restore')
      restored = await restoreWechatCheckpoint(store, { ...options.resume.owner, image: image.id }, options.resume.checkpoint, inputDir)
      lap('restore')
    }
    worker = new SandboxWorker({ image, inputsRoot: inputDir, socketPath: options.socketPath })
    sandbox = await worker.start({
      runId,
      inputs: [{ hostPath: turnFile, target: TURN_INPUT_TARGET }, ...(restored ? [{ hostPath: restored.directory, target: CHECKPOINT_TARGET }] : [])],
      limits,
      shmBytes: WECHAT_SHM_BYTES,
      env: { PLAZA_SKILL: 'wechat-report', PLAZA_THINKING: settings.thinking, PLAZA_GATEWAY_URL: relayUrl, WECHAT_REPORT_ACTION_THINKING: settings.actionThinking },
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
    if (restored) {
      /* 把检查点副本放进可写的工作区，再让 Pi 切到原来的会话，并核对会话编号 */
      enter('restore-session')
      const copy = await live.bash('cp -R /input/checkpoint/. /work/ && chmod -R u+rwX /work/wechat-report /work/.pi-sessions', { excludeFromContext: true })
      if (copy.exitCode !== 0) throw new Error('检查点副本无法复制进工作区')
      const switched = await live.rpc.request({ type: 'switch_session', sessionPath: restored.session.sessionFile }, { timeoutMs: 30_000 }) as { cancelled?: boolean }
      if (switched?.cancelled) throw new Error('Pi 没有切换到检查点里的会话')
      const state = await live.rpc.request({ type: 'get_state' }, { timeoutMs: 30_000 }) as { sessionId?: string }
      if (state.sessionId !== restored.session.sessionId) throw new Error('恢复后的 Pi 会话与检查点不符')
      live.session = { sessionId: restored.session.sessionId, sessionFile: restored.session.sessionFile }
      result.session = live.session
      lap('restore-session')
    }
    /* 安全点：取证完成、或一个写作批次已入库而下一批次还没开始。此时让 Pi 停下，恢复后从工作区文件续上 */
    let pauseHit = false
    let nextStatus = ''
    let askedUser = false
    live.onEvent((event) => {
      if (events.length < 20000) events.push(JSON.stringify(compact(event)))
      if (event.type === 'extension_ui_request' && ['confirm', 'input', 'select', 'editor'].includes(String(event.method))) askedUser = true
      if (event.type === 'tool_execution_end') {
        turn.toolCalls++
        if (event.isError) turn.failedToolCalls++
        const name = String(event.toolName ?? '?')
        turn.toolsByName[name] = (turn.toolsByName[name] ?? 0) + 1
        const status = workflowStatus(event)
        if (name === 'report_next') nextStatus = status
        progress({ type: 'tool', tool: name, isError: Boolean(event.isError), ...(status ? { status } : {}) })
        if (!pauseHit && SAFE_POINT_TOOLS.has(name) && !event.isError && status === 'writing_required' && options.pause?.requested()) {
          pauseHit = true
          void live.rpc.request({ type: 'abort' }, { timeoutMs: 20_000 }).catch(() => undefined)
        }
      }
    })

    /* 4. 桥接：沙箱里的回环中继经 Worker 接到网关 */
    enter('bridge')
    bridge = await openBridge(live, gateway, grant)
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
    if (!result.probes['gateway-models']?.startsWith('200:') || !result.probes['gateway-models'].includes('"youcai"')) {
      throw new Error(`沙箱经网关取不到已授权的模型：${result.probes['gateway-models']}`)
    }
    lap('probe')

    /* 6. 回合：真实模型经网关驱动取数、写作与成图 */
    enter('turn')
    const deadline = startedAt.getTime() + limits.maxDurationSec * 1000 - 30_000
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
          turn.finalText = String(last?.text ?? '').slice(0, 4000)
        }
      } finally {
        clearTimeout(timer)
        unsubscribe()
      }
    }
    await promptPi(result.prompt)
    // 启动阶段模型有时只读下一步就交回计划。仅在尚未取数、写作或询问用户时，沿用当前会话补一次指令。
    if (!options.resume && !pauseHit && live.rpc.isOpen && Date.now() < deadline &&
        shouldContinueReportCollection(requestText, turn, nextStatus, askedUser, gateway.auditFor(runId).some((entry) => entry.kind === 'talent'))) {
      events.push(JSON.stringify({ type: 'report_follow_through', reason: 'collection_required' }))
      await promptPi(continuationMarker(runId) + '\n请按已确定的范围，在当前工作区实际执行刚才的取数计划，完成写作并生成报告。缺少必需信息时请向用户说明。')
    }
    lap('turn')

    if (pauseHit) {
      /* 7a. 暂停：Pi 已在安全点停下。等它正常退出后冻结，把会话与工作文件存为检查点；沙箱在下一步回收 */
      enter('quiesce')
      await quiesce(30_000)
      if (result.sandbox?.piExitStatus !== 0 || !live.session) throw new Error('Pi 没有在安全点正常退出，不能保存检查点')
      enter('checkpoint')
      result.checkpoint = await saveWechatCheckpoint(store, { ...options.pause!.owner, image: image.id }, live.session, live)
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
        /* 回合中途失败时，已写出的会话与取数结果仍然要留下来 */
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
  result.gateway = {
    modelRequests: audit.filter((entry) => entry.kind === 'model' && entry.status === 200).length,
    talentQueries: talent.filter((entry) => entry.command === 'query' && entry.exitCode === 0).length,
    talent,
    rejected: audit.filter((entry) => entry.status >= 400).length,
  }
  await gateway.close().catch(() => undefined)
  if (collected.length) result.readback = await verifyStored(collected)

  const kept = result.readback?.mismatches.length === 0
  if (result.outcome !== 'aborted' && result.outcome !== 'paused') {
    if (errors.length) result.outcome = 'failed'
    else if (result.delivery && kept) result.outcome = 'delivered'
    else if (!turn.settled) result.outcome = 'timeout'
    else result.outcome = 'incomplete'
  }
  result.finishedAt = new Date().toISOString()
  await writeFile(join(runDir, 'events.jsonl'), `${events.join('\n')}\n`, { mode: 0o600 })
  await writeFile(join(runDir, 'gateway-audit.json'), `${JSON.stringify(audit, null, 2)}\n`, { mode: 0o600 })
  await writeFile(join(runDir, 'run.json'), `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 })
  return result
}

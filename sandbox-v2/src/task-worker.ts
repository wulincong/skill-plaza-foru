/* 常驻任务 Worker：从任务库领取排队任务，在 runsc 沙箱里执行，把进度与终态写回任务库。
   - 进程租约：同一台机器同一时间只有一个 Worker；旧进程确认退出后才可接管。
   - 重启对账：接管后先回收旧尝试留下的容器与工作卷，确认都已停止才开始领取。
   - 围栏：领取、进度事件与终态都按活动租约和 attemptId 核对，旧 Worker 迟到的回执写不进去。
   - 取消：执行期间轮询任务库，收到取消请求就撤销本次尝试——先吊销网关授权，再停止并回收沙箱。
   执行只走 sandbox-v2 的 runner，不回退到宿主 Pi。这里不安装进程级的异常处理：
   进程崩溃就退出，留下的执行由下一次启动时的对账收尾。 */

import { randomBytes } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { errorMessage } from './errors.ts'
import { loadImageLock, SandboxWorker } from './sandbox.ts'
import { QueueError, type Task, type TaskResult, type TaskStore } from './task-store.ts'
import { WECHAT_IMAGE_LOCK_FILE, runWechatReport, type WechatProgress, type WechatRunResult } from './wechat.ts'

export interface AttemptJob {
  taskId: string
  attemptId: string
  runId: string
  workerId: string
  requestText: string
}

export interface AttemptControl {
  /* 撤销后 runner 应立即停止并回收沙箱 */
  signal: AbortSignal
  /* 撤销的原因：cancel 是用户取消，stop 是 Worker 自身停止 */
  reason(): 'cancel' | 'stop' | null
  progress(kind: string, payload: unknown): void
}

export interface AttemptOutcome {
  status: 'succeeded' | 'failed' | 'cancelled' | 'interrupted'
  error?: string | null
  result?: TaskResult | null
  /* 本次尝试写进私有存储的成品目录；结果没有被采纳时由 Worker 删除 */
  deliveryDirectory?: string
}

export interface TaskWorkerOptions {
  store: TaskStore
  globalSlots?: number
  userSlots?: number
  /* 一次尝试的执行；缺省调用 wechat-report 的 runner，状态目录与任务库同在一处 */
  execute?: (job: AttemptJob, control: AttemptControl, stateDir: string) => Promise<AttemptOutcome>
  /* 回收某个 runId 的全部沙箱资源，确认已清空后才算完成 */
  reclaim?: (runId: string) => Promise<void>
  workerId?: string
  pollMs?: number
  heartbeatMs?: number
  cancelPollMs?: number
  /* 重启对账时回收失败后的重试间隔 */
  reconcileRetryMs?: number
  log?: (message: string) => void
}

export interface TaskWorker {
  readonly workerId: string
  /* 停止领取，撤销进行中的尝试并把它们记为中断 */
  stop(): Promise<void>
  /* 通道全部退出后兑现（正常停止或租约丢失） */
  done: Promise<void>
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const slots = (value: number | undefined, fallback: number) => {
  const size = value ?? fallback
  if (!Number.isInteger(size) || size < 1 || size > 32) throw new QueueError('INVALID', '名额必须是 1–32 的整数')
  return size
}

/* 对用户可见的执行摘要：不带宿主路径 */
function summarize(result: WechatRunResult): TaskResult {
  const sandbox = result.sandbox
  return {
    outcome: result.outcome,
    phase: result.phase,
    errors: result.errors.slice(0, 20).map((error) => error.slice(0, 500)),
    image: result.image,
    model: result.model,
    sandbox: sandbox
      ? { containerId: sandbox.containerId, runtime: sandbox.runtime, user: sandbox.user, readonlyRootfs: sandbox.readonlyRootfs, networks: sandbox.networks, mounts: sandbox.mounts, shmBytes: sandbox.shmBytes }
      : null,
    attestation: result.attestation,
    turn: result.turn,
    gateway: { modelRequests: result.gateway.modelRequests, talentQueries: result.gateway.talentQueries, rejected: result.gateway.rejected },
    delivery: result.delivery ? { id: result.delivery.id, bytes: result.delivery.bytes, files: result.delivery.files, web: result.delivery.web, downloads: result.delivery.downloads } : null,
    timingsMs: result.timingsMs,
  }
}

function progressEvent(update: WechatProgress): [string, unknown] {
  if (update.type === 'phase') return ['task.phase', { phase: update.phase }]
  if (update.type === 'tool') return ['task.tool', { tool: update.tool, isError: update.isError }]
  return ['task.sandbox', { runtime: update.runtime, user: update.user, image: update.image }]
}

async function executeWechat(job: AttemptJob, control: AttemptControl, stateDir: string): Promise<AttemptOutcome> {
  const result = await runWechatReport({
    requestText: job.requestText,
    runId: job.runId,
    store: stateDir,
    signal: control.signal,
    onProgress: (update) => control.progress(...progressEvent(update)),
  })
  if (result.outcome === 'delivered' && result.delivery) return { status: 'succeeded', result: summarize(result), deliveryDirectory: result.delivery.directory }
  if (result.outcome === 'aborted') return { status: control.reason() === 'stop' ? 'interrupted' : 'cancelled', error: control.reason() === 'stop' ? 'Worker 停止，执行中断' : '任务已取消' }
  return { status: 'failed', error: result.errors.join('；') || result.outcome, result: summarize(result) }
}

/* 按运行标签回收沙箱资源；只对任务库里登记过的 runId 调用，不碰其他入口的运行 */
function dockerReclaim(): (runId: string) => Promise<void> {
  let sandbox: Promise<SandboxWorker> | null = null
  return async (runId) => {
    sandbox ??= loadImageLock(WECHAT_IMAGE_LOCK_FILE).then((image) => new SandboxWorker({ image }))
    const report = await (await sandbox).reclaim(runId)
    if (report.containers.length + report.volumes.length === 0) return
  }
}

export async function runTaskWorker(options: TaskWorkerOptions): Promise<TaskWorker> {
  const store = options.store
  const workerId = options.workerId ?? randomBytes(8).toString('hex')
  const claim = { workerId, globalSlots: slots(options.globalSlots, 2), userSlots: slots(options.userSlots, 1) }
  const stateDir = dirname(store.file)
  const execute = options.execute ?? executeWechat
  const reclaim = options.reclaim ?? dockerReclaim()
  const log = options.log ?? ((message: string) => console.log(`[task-worker ${workerId}] ${message}`))
  const pollMs = options.pollMs ?? 500
  const heartbeatMs = options.heartbeatMs ?? 5000
  const cancelPollMs = options.cancelPollMs ?? 500
  const reconcileRetryMs = options.reconcileRetryMs ?? 5000

  /* 1. 租约：旧进程还活着就不接管，直接退出 */
  if (store.acquireLease({ workerId, pid: process.pid }) === 'busy') {
    throw new QueueError('CONFLICT', '已有 Worker 进程在运行，这个进程不领取任务')
  }

  /* 2. 重启对账：旧 Worker 留下的执行，先确认容器与工作卷都已回收，再记为中断 */
  const leftovers = store.active()
  for (const task of leftovers) {
    if (!task.runId || !task.attemptId) continue
    for (let tries = 1; ; tries++) {
      try {
        await reclaim(task.runId)
        break
      } catch (error) {
        if (tries === 1) log(`任务 ${task.id} 的旧执行 ${task.runId} 未能确认回收，暂不领取新任务：${errorMessage(error)}`)
        await sleep(reconcileRetryMs)
      }
    }
    const final = store.interrupt(task.id, task.attemptId, workerId, 'Worker 重启，执行中断')
    log(`任务 ${task.id} 的旧执行已回收（${task.runId}），记为${final?.status === 'cancelled' ? '已取消' : '中断'}，不自动重跑`)
  }

  /* 3. 通道：每条通道领取并执行一个任务，全局名额就是通道数 */
  let stopping = false
  let lost = false
  const active = new Set<(why: 'stop') => void>()
  const lanes: Promise<void>[] = []

  const loseLease = (reason: string) => {
    if (lost || stopping) return
    lost = true
    log(`${reason}，停止领取并撤销进行中的执行`)
    for (const abort of active) abort('stop')
  }

  const attempt = async (task: Task): Promise<void> => {
    const attemptId = task.attemptId!
    const controller = new AbortController()
    let reason: 'cancel' | 'stop' | null = null
    const abort = (why: 'cancel' | 'stop') => {
      reason ??= why
      controller.abort()
    }
    active.add(() => abort('stop'))
    const poll = setInterval(() => {
      try {
        if (!reason && store.cancelRequested(task.id, attemptId)) abort('cancel')
      } catch {
        /* 读不到任务库时下次再看 */
      }
    }, cancelPollMs)
    let outcome: AttemptOutcome
    try {
      outcome = await execute(
        { taskId: task.id, attemptId, runId: task.runId!, workerId, requestText: task.requestText },
        {
          signal: controller.signal,
          reason: () => reason,
          progress: (kind, payload) => {
            store.appendEvent({ taskId: task.id, attemptId, workerId, kind, payload })
          },
        },
        stateDir,
      )
    } catch (error) {
      outcome = { status: 'failed', error: errorMessage(error) }
    } finally {
      clearInterval(poll)
      active.delete(() => abort('stop'))
    }
    /* 撤销的原因决定记法：Worker 停止记为中断，用户取消记为已取消 */
    if (reason === 'stop') outcome = { ...outcome, status: 'interrupted', error: 'Worker 停止，执行中断' }
    else if (reason === 'cancel' && outcome.status !== 'failed') outcome = { ...outcome, status: 'cancelled', error: '任务已取消' }
    const final = store.finish({ taskId: task.id, attemptId, workerId, status: outcome.status, error: outcome.error ?? null, result: outcome.result ?? null })
    if (!final) {
      /* 这次尝试已经不拥有任务（租约易主或尝试已失效）：它写出的成品没有任何引用 */
      if (outcome.deliveryDirectory) await rm(outcome.deliveryDirectory, { recursive: true, force: true }).catch(() => undefined)
      if (!store.renewLease(workerId)) loseLease('租约已不属于本进程')
      else log(`任务 ${task.id} 的尝试 ${attemptId} 已失效，回执未写入`)
      return
    }
    if (final.status !== 'succeeded' && outcome.deliveryDirectory) await rm(outcome.deliveryDirectory, { recursive: true, force: true }).catch(() => undefined)
    log(`任务 ${task.id} ${final.status}${final.error ? `：${final.error}` : ''}（尝试 ${attemptId.slice(0, 8)}，运行 ${task.runId}）`)
  }

  const lane = async (): Promise<void> => {
    while (!stopping && !lost) {
      let task: Task | null = null
      try {
        task = store.hasQueued() ? store.claimNext(claim) : null
      } catch (error) {
        loseLease(`领取失败：${errorMessage(error)}`)
        break
      }
      if (!task) {
        await sleep(pollMs)
        continue
      }
      await attempt(task)
    }
  }

  const heartbeat = setInterval(() => {
    try {
      if (!store.renewLease(workerId)) loseLease('租约已不属于本进程')
    } catch (error) {
      loseLease(`续约失败：${errorMessage(error)}`)
    }
  }, heartbeatMs)

  for (let index = 0; index < claim.globalSlots; index++) lanes.push(lane())
  log(`就绪：全局 ${claim.globalSlots} 个名额，每人 ${claim.userSlots} 个${leftovers.length ? `；已对账 ${leftovers.length} 个旧执行` : ''}`)

  const done = Promise.all(lanes).then(async () => {
    clearInterval(heartbeat)
    if (!lost && store.lease()?.workerId === workerId) store.releaseLease(workerId)
  })

  return {
    workerId,
    stop: async () => {
      stopping = true
      for (const abort of active) abort('stop')
      await done
    },
    done,
  }
}

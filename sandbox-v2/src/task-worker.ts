/* 常驻任务 Worker：从任务库领取排队任务，在 runsc 沙箱里执行，把进度与终态写回任务库。
   - 进程租约：同一台机器同一时间只有一个 Worker；旧进程确认退出后才可接管。
   - 重启对账：接管后先回收旧尝试留下的容器与工作卷，确认都已停止才开始领取。
   - 围栏：领取、进度事件与终态都按活动租约和 attemptId 核对，旧 Worker 迟到的回执写不进去。
   - 取消：执行期间轮询任务库，收到取消请求就撤销本次尝试——先吊销网关授权，再停止并回收沙箱。
   Worker 只消费统一的执行契约：任务带着技能名，执行器按受信技能登记决定装什么、能拿什么能力、停在哪。
   这里没有按技能名的分支。执行只走 sandbox-v2 的执行器，不回退到宿主 Pi。
   不安装进程级的异常处理：进程崩溃就退出，留下的执行由下一次启动时的对账收尾。 */

import type { Context } from './materials.ts'
import { randomBytes } from 'node:crypto'
import { readdir, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { discardCheckpoint as removeCheckpoint, type CheckpointRef } from './checkpoint.ts'
import { errorMessage } from './errors.ts'
import { composeChatSkills, loadSkillRegistry } from './skill-registry.ts'
import { loadImageLock, SandboxWorker } from './sandbox.ts'
import { QueueError, type Task, type TaskResult, type TaskStore } from './task-store.ts'
import { runSkill, type RunProgress, type RunResult } from './runner.ts'

export interface AttemptJob {
  context: Context
  taskId: string
  attemptId: string
  runId: string
  workerId: string
  /* 任务归属：检查点与网关授权与它绑定 */
  ownerId: string
  /* 受信技能登记里的技能名 */
  skill: string
  requestText: string
  /* 续跑时的起点；首次执行为空 */
  checkpoint: CheckpointRef | null
  /* 首轮写进工作区的回合输入；续跑时原样沿用 */
  turnInput: string | null
  inputs: Record<string, string> | null
}

export interface AttemptControl {
  /* 撤销后 runner 应立即停止并回收沙箱 */
  signal: AbortSignal
  /* 撤销的原因：cancel 是用户取消，stop 是 Worker 自身停止 */
  reason(): 'cancel' | 'stop' | null
  /* 任务是否被要求在下一个安全点暂停 */
  pauseRequested(): boolean
  progress(kind: string, payload: unknown): void
}

export interface AttemptOutcome {
  /* paused：已在安全点停下并存了检查点，沙箱已回收，等 Worker 登记 */
  status: 'succeeded' | 'failed' | 'cancelled' | 'interrupted' | 'paused'
  error?: string | null
  result?: TaskResult | null
  checkpoint?: CheckpointRef | null
  turnInput?: string
  inputs?: Record<string, string>
  /* 本次尝试写进私有存储的成品目录；结果没有被采纳时由 Worker 删除 */
  deliveryDirectory?: string
}

export interface TaskWorkerOptions {
  store: TaskStore
  globalSlots?: number
  userSlots?: number
  /* 一次尝试的执行；缺省按技能登记调用通用执行器，状态目录与任务库同在一处 */
  execute?: (job: AttemptJob, control: AttemptControl, stateDir: string) => Promise<AttemptOutcome>
  /* 回收某个 runId 的全部沙箱资源，确认已清空后才算完成 */
  reclaim?: (runId: string) => Promise<void>
  /* 列出某个 runId 在 Docker 里还剩的容器与工作卷 */
  list?: (runId: string) => Promise<{ containers: string[]; volumes: string[] }>
  /* 暂停后确认回收的重试次数，用尽即停机 */
  confirmTries?: number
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
  /* 通道全部退出后兑现（正常停止、租约丢失或无法确认回收而停机） */
  done: Promise<void>
  /* 非空表示 Worker 因为无法确认沙箱回收而停机，进程应以失败退出，留给重启对账 */
  readonly failure: Promise<string | null>
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const slots = (value: number | undefined, fallback: number) => {
  const size = value ?? fallback
  if (!Number.isInteger(size) || size < 1 || size > 32) throw new QueueError('INVALID', '名额必须是 1–32 的整数')
  return size
}

/* 对用户可见的执行摘要：不带宿主路径 */
function summarize(result: RunResult): TaskResult {
  const sandbox = result.sandbox
  return {
    outcome: result.outcome,
    skill: result.skill,
    phase: result.phase,
    errors: result.errors.slice(0, 20).map((error) => error.slice(0, 500)),
    image: result.image,
    model: result.model,
    sandbox: sandbox
      ? { containerId: sandbox.containerId, runtime: sandbox.runtime, user: sandbox.user, readonlyRootfs: sandbox.readonlyRootfs, networks: sandbox.networks, mounts: sandbox.mounts, shmBytes: sandbox.shmBytes }
      : null,
    attestation: result.attestation,
    turn: result.turn,
    gateway: { modelRequests: result.gateway.modelRequests, talentQueries: result.gateway.talentQueries, rejected: result.gateway.rejected, web: result.gateway.web, knowledge: result.gateway.knowledge },
    delivery: result.delivery ? { id: result.delivery.id, bytes: result.delivery.bytes, files: result.delivery.files, web: result.delivery.web, downloads: result.delivery.downloads } : null,
    timingsMs: result.timingsMs,
    session: result.session ? { sessionId: result.session.sessionId } : null,
    resumed: result.resumed,
  }
}

function progressEvent(update: RunProgress): [string, unknown] {
  if (update.type === 'execution') return ['task.execution', { index:update.index, step:update.step }]
  if (update.type === 'phase') return ['task.phase', { phase: update.phase }]
  if (update.type === 'tool') return ['task.tool', update.status ? { tool: update.tool, isError: update.isError, status: update.status } : { tool: update.tool, isError: update.isError }]
  return ['task.sandbox', { runtime: update.runtime, user: update.user, image: update.image }]
}

/* 按任务带来的技能名取受信登记，交给通用执行器。执行器不认识具体技能；暂停、续跑与产物的取舍在这里统一处理 */
async function executeSkill(job: AttemptJob, control: AttemptControl, stateDir: string): Promise<AttemptOutcome> {
  const registry = await loadSkillRegistry()
  const primary = registry.get(job.skill)
  if (!primary) return { status: 'failed', error: `技能 ${job.skill} 没有登记，无法执行` }
  const spec = composeChatSkills(registry, primary, job.context.skills)
  const owner = { ownerId: job.ownerId, taskId: job.taskId, attemptId: job.attemptId }
  /* 续跑只用任务库里的东西：检查点引用和首轮写进工作区的输入，不依赖上一次运行的目录。
     早期的公众号任务只存了一个输入文件，按登记的输入文件名补齐 */
  const inputs = job.inputs ?? (job.turnInput ? { [spec.declaration.input ?? 'task-input.json']: job.turnInput } : null)
  const result = await runSkill({
    spec,
    requestText: job.requestText,
    context: job.context, model: job.context.model,
    runId: job.runId,
    store: stateDir,
    signal: control.signal,
    onProgress: (update) => control.progress(...progressEvent(update)),
    pause: { requested: control.pauseRequested },
    owner,
    resume: job.checkpoint && inputs ? { checkpoint: job.checkpoint, inputs } : undefined,
  })
  /* 这次执行新存下的检查点与写出的成品：没被采纳时由 Worker 回收 */
  const produced = { checkpoint: result.checkpoint, deliveryDirectory: result.delivery?.directory }
  if (result.outcome === 'paused') return { status: 'paused', turnInput: result.turnInput, inputs: result.inputs, ...produced }
  if (result.outcome === 'delivered' && result.delivery && job.checkpoint && result.gateway.talentQueries > 0) {
    return { status: 'failed', error: '续跑时重复读取了岗位数据，成品不登记', result: summarize(result), ...produced }
  }
  if ((result.outcome === 'delivered' && result.delivery) || result.outcome === 'answered') return { status: 'succeeded', result: summarize(result), ...produced }
  if (result.outcome === 'aborted') return { status: control.reason() === 'stop' ? 'interrupted' : 'cancelled', error: control.reason() === 'stop' ? 'Worker 停止，执行中断' : '任务已取消', ...produced }
  return { status: 'failed', error: result.errors.join('；') || result.outcome, result: summarize(result), ...produced }
}

/* 按运行标签回收与列出沙箱资源；只对任务库里登记过的 runId 调用，不碰其他入口的运行 */
function dockerReclaim(): { reclaim: (runId: string) => Promise<void>; list: (runId: string) => Promise<{ containers: string[]; volumes: string[] }> } {
  let sandbox: Promise<SandboxWorker> | null = null
  /* 回收与列出只按运行标签找资源，与镜像无关；用登记里的第一份镜像登记构造查询器即可 */
  const worker = () => (sandbox ??= loadImageLock()
    .then((image) => new SandboxWorker({ image })))
  return {
    reclaim: async (runId) => {
      await (await worker()).reclaim(runId)
    },
    list: (runId) => worker().then((item) => item.list(runId)),
  }
}

export async function runTaskWorker(options: TaskWorkerOptions): Promise<TaskWorker> {
  const store = options.store
  const workerId = options.workerId ?? randomBytes(8).toString('hex')
  const claim = { workerId, globalSlots: slots(options.globalSlots, 2), userSlots: slots(options.userSlots, 1) }
  const stateDir = dirname(store.file)
  const execute = options.execute ?? executeSkill
  const docker = dockerReclaim()
  const reclaim = options.reclaim ?? docker.reclaim
  const list = options.list ?? docker.list
  const confirmTries = options.confirmTries ?? 12
  /* 确认一次执行在 Docker 里已经不留任何容器与工作卷：先按标签回收，再查一遍。返回 null 表示已确认 */
  const confirmReclaimed = async (runId: string): Promise<string | null> => {
    try {
      await reclaim(runId)
      const left = await list(runId)
      return left.containers.length + left.volumes.length ? `仍有 ${left.containers.length} 个容器、${left.volumes.length} 个工作卷` : null
    } catch (error) {
      return errorMessage(error)
    }
  }
  const log = options.log ?? ((message: string) => console.log(`[task-worker ${workerId}] ${message}`))
  const pollMs = options.pollMs ?? 500
  const heartbeatMs = options.heartbeatMs ?? 5000
  if (heartbeatMs < 1 || heartbeatMs >= 15000) throw new QueueError('INVALID','心跳周期必须小于租约有效期')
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
      const problem = await confirmReclaimed(task.runId)
      if (!problem) break
      if (tries === 1) log(`任务 ${task.id} 的旧执行 ${task.runId} 未能确认回收（${problem}），暂不领取新任务`)
      await sleep(reconcileRetryMs)
    }
    /* 对账可能比租约的有效时长还慢。心跳要等对账结束才开始，所以每次写终态之前先续一次租约；
       续不上，或者写入被围栏拒绝，就停下来报错，不能让任务一直占着名额 */
    if (!store.renewLease(workerId)) throw new QueueError('CONFLICT', '租约已不属于本进程，启动对账中止')
    const final = store.interrupt(task.id, task.attemptId, workerId, 'Worker 重启，执行中断')
    if (!final) throw new QueueError('CONFLICT', `任务 ${task.id} 的中断状态没有写入任务库，启动对账中止`)
    log(`任务 ${task.id} 的旧执行已回收（${task.runId}），记为${final.status === 'cancelled' ? '已取消' : '中断'}，不自动重跑`)
  }

  /* 回收无人引用的检查点快照：迟到尝试写出的，或保存到一半崩溃留下的。此时没有执行在进行，可以放心清 */
  store.releaseTerminalCheckpoints()
  const keptCheckpoints = new Set(store.checkpointIds())
  let swept = 0
  for (const entry of await readdir(join(stateDir, 'checkpoints'), { withFileTypes: true }).catch(() => [])) {
    if (entry.name.startsWith('.pending-') || (entry.isDirectory() && !keptCheckpoints.has(entry.name))) {
      await rm(join(stateDir, 'checkpoints', entry.name), { recursive: true, force: true })
      swept++
    }
  }
  if (swept) log(`已回收 ${swept} 份无人引用的检查点快照`)

  /* 3. 通道：每条通道领取并执行一个任务，全局名额就是通道数 */
  let stopping = false
  let lost = false
  /* 回收得不到确认的运行。集合非空时封锁领取：每个暂停只解除自己的封锁，一个收尾不能替另一个解锁 */
  const unconfirmed = new Set<string>()
  const blocked = () => unconfirmed.size > 0
  let halted: string | null = null
  const active = new Set<(why: 'stop') => void>()
  const lanes: Promise<void>[] = []

  const loseLease = (reason: string) => {
    if (lost || stopping) return
    lost = true
    halted = reason
    log(`${reason}，停止领取并撤销进行中的执行`)
    for (const abort of active) abort('stop')
  }
  /* 无法确认某个沙箱已经回收：停机，任务保持原状态并继续占着名额，留给重启后的对账 */
  const halt = (reason: string) => {
    if (halted || lost || stopping) return
    halted = reason
    log(`${reason}，Worker 停机：任务保持原状，重启后由对账收尾`)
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
    active.add(abort)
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
        {
          context: store.context(task.ownerId, task.id),
          taskId: task.id, attemptId, runId: task.runId!, workerId, ownerId: task.ownerId, skill: task.skill, requestText: task.requestText,
          checkpoint: task.checkpoint, turnInput: task.turnInput, inputs: task.inputs,
        },
        {
          signal: controller.signal,
          reason: () => reason,
          /* 安全点到来时直接问任务库，不靠轮询留下的旧结果 */
          pauseRequested: () => reason === null && store.pauseRequested(task.id, attemptId),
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
      active.delete(abort)
    }
    /* 撤销的原因决定记法：Worker 停止记为中断，用户取消记为已取消。
       撤销与暂停撞在一起时，刚存下的快照没人引用，当场回收 */
    if (reason === 'stop' || reason === 'cancel') {
      if (outcome.status === 'paused') await removeCheckpoint(stateDir, outcome.checkpoint)
      outcome = { ...outcome, status: reason === 'stop' ? 'interrupted' : 'cancelled', error: reason === 'stop' ? 'Worker 停止，执行中断' : '任务已取消' }
    }
    if (outcome.status === 'paused') {
      /* 登记暂停之前再向 Docker 确认一次：这个运行不能留下任何容器与工作卷。
         从发起确认起就封锁领取，确认不了继续封锁并重试，任务继续占着名额；重试用尽则停机，留给重启对账 */
      unconfirmed.add(task.runId!)
      for (let tries = 1; ; tries++) {
        const problem = await confirmReclaimed(task.runId!)
        if (!problem) break
        if (tries === 1) log(`任务 ${task.id} 暂停后未能确认沙箱已回收（${problem}），暂停领取新任务`)
        if (tries >= confirmTries) {
          await removeCheckpoint(stateDir, outcome.checkpoint)
          halt(`任务 ${task.id} 的沙箱回收得不到确认（${problem}）`)
          return
        }
        await sleep(reconcileRetryMs)
      }
      unconfirmed.delete(task.runId!)
      /* 沙箱确已回收。只有任务仍在等待暂停、且这次尝试仍持有租约时才登记；登记不上的快照回收 */
      const committed = outcome.checkpoint
        ? store.commitPause({ taskId: task.id, attemptId, workerId, checkpoint: outcome.checkpoint, turnInput: outcome.turnInput ?? '', inputs: outcome.inputs })
        : null
      if (!committed) {
        await removeCheckpoint(stateDir, outcome.checkpoint)
        /* 竞态以取消为先：登记之前任务已被要求取消，就按取消收尾 */
        const current = store.get(task.ownerId, task.id)
        if (current?.status === 'cancel_requested') {
          const settled = store.finish({ taskId: task.id, attemptId, workerId, status: 'cancelled', error: '任务已取消' })
          log(`任务 ${task.id} ${settled?.status ?? '已由别人收尾'}：取消先于暂停登记`)
          return
        }
        if (!store.renewLease(workerId)) loseLease('租约已不属于本进程')
        else log(`任务 ${task.id} 的暂停没有登记：任务状态已变化或没有存下检查点，快照已回收`)
        return
      }
      if (committed.previous) await removeCheckpoint(stateDir, committed.previous)
      log(`任务 ${task.id}（${task.skill}）已在安全点暂停（尝试 ${attemptId.slice(0, 8)}，运行 ${task.runId}）`)
      return
    }
    const final = store.finish({ taskId: task.id, attemptId, workerId, status: outcome.status, error: outcome.error ?? null, result: outcome.result ?? null })
    if (!final) {
      /* 这次尝试已经不拥有任务（租约易主或尝试已失效）：它写出的成品没有任何引用 */
      if (outcome.deliveryDirectory) await rm(outcome.deliveryDirectory, { recursive: true, force: true }).catch(() => undefined)
      if (task.checkpoint && !store.checkpointIds().includes(task.checkpoint.id)) await removeCheckpoint(stateDir, task.checkpoint)
      if (!store.renewLease(workerId)) loseLease('租约已不属于本进程')
      else log(`任务 ${task.id} 的尝试 ${attemptId} 已失效，回执未写入`)
      return
    }
    if (final.status !== 'succeeded' && outcome.deliveryDirectory) await rm(outcome.deliveryDirectory, { recursive: true, force: true }).catch(() => undefined)
    /* 任务彻底结束后不再续跑，检查点随之回收；中断但仍有检查点的任务保留它，供再次续跑 */
    if (task.checkpoint && ['succeeded', 'failed', 'cancelled'].includes(final.status) && store.clearCheckpoint(task.id, task.checkpoint.id)) {
      await removeCheckpoint(stateDir, task.checkpoint)
    }
    /* 这次执行新存下却没有被采纳的快照（例如回收没能确认、或暂停请求来得太晚）一并回收 */
    if (outcome.checkpoint && outcome.checkpoint.id !== final.checkpoint?.id) await removeCheckpoint(stateDir, outcome.checkpoint)
    log(`任务 ${task.id}（${task.skill}）${final.status}${final.error ? `：${final.error}` : ''}（尝试 ${attemptId.slice(0, 8)}，运行 ${task.runId}）`)
  }

  const lane = async (): Promise<void> => {
    while (!stopping && !lost && !halted) {
      /* 回收得不到确认期间不启动任何新任务，但要留在原地等封锁解除 */
      if (blocked()) {
        await sleep(reconcileRetryMs)
        continue
      }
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

  const failure: Promise<string | null> = Promise.all(lanes).then(async () => {
    clearInterval(heartbeat)
    if (!lost && store.lease()?.workerId === workerId) store.releaseLease(workerId)
    return lost && store.lease()?.workerId !== workerId ? null : halted
  })
  const done = failure.then(() => undefined)

  return {
    workerId,
    failure,
    stop: async () => {
      stopping = true
      for (const abort of active) abort('stop')
      await done
    },
    done,
  }
}

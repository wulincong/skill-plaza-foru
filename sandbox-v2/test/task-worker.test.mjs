import assert from 'node:assert/strict'
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { QueueError, TaskStore } from '../src/task-store.ts'
import { runTaskWorker } from '../src/task-worker.ts'

const TEXT = '广东省人工智能产业人才需求，供高职院校专业负责人阅读'
const DEAD_PID = 0x7ffffffe

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
/* 等到条件成立；超时返回 false，避免测试挂死 */
async function until(predicate, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  while (!(await predicate()) && Date.now() < deadline) await sleep(5)
  return predicate()
}
const exists = (path) => access(path).then(() => true, () => false)

async function openQueue(t) {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-task-worker-'))
  const store = TaskStore.open(dir)
  t.after(() => {
    store.close()
    return rm(dir, { recursive: true, force: true })
  })
  const submit = (owner, requestId) => store.submit({ ownerId: owner, requestId, skill: 'wechat-report', requestText: TEXT }).task
  const status = (task) => store.get(task.ownerId, task.id).status
  return { dir, store, submit, status }
}

const settings = { globalSlots: 2, userSlots: 1, pollMs: 10, heartbeatMs: 40, cancelPollMs: 10, reconcileRetryMs: 20, log: () => {} }

/* 假装这次尝试已经把成品写进私有存储；没被采纳时 Worker 应删掉这个目录 */
async function delivered() {
  const directory = await mkdtemp(join(tmpdir(), 'plaza-fake-delivery-'))
  await writeFile(join(directory, 'metadata.json'), '{}')
  return { status: 'succeeded', result: { outcome: 'delivered', phase: 'collected', delivery: { bytes: 2, files: 1, web: 1, downloads: 0 } }, deliveryDirectory: directory }
}

const revoked = (control) => ({ status: 'failed', error: `执行被撤销（${control.reason()}）`, result: { outcome: 'aborted', phase: 'aborted' } })

/* 节奏由测试控制的执行：写两条进度后等自己的闸门；被撤销就按撤销返回 */
function controlled() {
  const gates = new Map()
  const started = []
  const run = async (job, control) => {
    started.push(job)
    control.progress('task.phase', { phase: 'turn' })
    control.progress('task.tool', { tool: 'bash', isError: false })
    if (!control.signal.aborted) {
      await new Promise((resolve) => {
        gates.set(job.taskId, resolve)
        control.signal.addEventListener('abort', () => resolve(), { once: true })
      })
    }
    return control.signal.aborted ? revoked(control) : delivered()
  }
  const release = (job) => gates.get(job.taskId)?.()
  return { run, started, release }
}

/* 等到撤销才返回，并且返回一份"晚到的成功"：模拟取消与完成几乎同时发生 */
function lateSuccess() {
  let outcome = null
  const run = async (_job, control) => {
    await new Promise((resolve) => control.signal.addEventListener('abort', () => resolve(), { once: true }))
    outcome = await delivered()
    return outcome
  }
  return { run, outcome: () => outcome }
}

test('全局 2、单人 1：A1 与 B1 同时执行，A2 排队，名额空出后自动领取', async (t) => {
  const { store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const b1 = submit('test:B', 'b1')
  const a2 = submit('test:A', 'a2')
  const fake = controlled()
  const worker = await runTaskWorker({ store, ...settings, execute: fake.run })
  t.after(() => worker.stop())

  assert.equal(await until(() => fake.started.length === 2), true)
  assert.deepEqual(fake.started.map((job) => job.taskId).sort(), [a1.id, b1.id].sort())
  await sleep(80)
  assert.equal(fake.started.length, 2, 'A 的第二个任务在 A1 结束前不会被领取')
  assert.equal(status(a2), 'queued')

  /* 执行拿到的是领取时登记的尝试号与 runId，容器标签因此能与任务对上 */
  const claimed = store.get('test:A', a1.id)
  const job = fake.started.find((item) => item.taskId === a1.id)
  assert.equal(job.attemptId, claimed.attemptId)
  assert.equal(job.runId, claimed.runId)
  assert.equal(job.workerId, worker.workerId)
  assert.deepEqual(store.events(a1.id).map((event) => event.kind), ['task.submitted', 'task.claimed', 'task.phase', 'task.tool'])

  fake.release(job)
  assert.equal(await until(() => fake.started.length === 3), true)
  assert.equal(fake.started[2].taskId, a2.id, 'A1 的名额空出后交给 A2')
  assert.equal(status(a1), 'succeeded')
  for (const item of fake.started.slice(1)) fake.release(item)
  assert.equal(await until(() => store.active().length === 0), true)
  assert.deepEqual([a1, b1, a2].map(status), ['succeeded', 'succeeded', 'succeeded'])
  assert.equal(store.events(a2.id).at(-1).kind, 'task.succeeded')
  await worker.stop()
})

test('执行中取消：撤销本次尝试，晚到的成功记为已取消，未被采纳的成品被删除；排队中的任务直接取消', async (t) => {
  const { store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const a2 = submit('test:A', 'a2')
  const late = lateSuccess()
  const worker = await runTaskWorker({ store, ...settings, execute: late.run })
  t.after(() => worker.stop())
  assert.equal(await until(() => status(a1) === 'running'), true)
  /* 先取消还在排队的任务：它不会被领取 */
  assert.equal(store.requestCancel('test:A', a2.id).status, 'cancelled')

  assert.equal(store.requestCancel('test:A', a1.id).status, 'cancel_requested')
  assert.equal(await until(() => status(a1) === 'cancelled'), true)
  assert.equal(late.outcome().status, 'succeeded', '执行在撤销后才交出结果')
  assert.equal(await until(async () => !(await exists(late.outcome().deliveryDirectory))), true, '取消之后产出的成品没有任何任务引用，已删除')
  assert.equal(store.get('test:A', a1.id).error, '任务已取消')
  assert.equal(store.events(a1.id).at(-1).kind, 'task.cancelled')

  await sleep(80)
  assert.equal(status(a2), 'cancelled')
  assert.equal(store.events(a2.id).some((event) => event.kind === 'task.claimed'), false, '排队中取消的任务从未被领取')
  await worker.stop()
})

test('Worker 停止：进行中的尝试被撤销并记为中断，租约释放后新的 Worker 可以接手', async (t) => {
  const { store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const b1 = submit('test:B', 'b1')
  const fake = controlled()
  const worker = await runTaskWorker({ store, ...settings, execute: fake.run })
  assert.equal(await until(() => fake.started.length === 2), true)

  await worker.stop()
  assert.equal(status(a1), 'interrupted')
  assert.equal(store.get('test:A', a1.id).error, 'Worker 停止，执行中断')
  assert.equal(status(b1), 'interrupted')
  assert.equal(store.lease(), null)

  const next = controlled()
  const successor = await runTaskWorker({ store, ...settings, execute: next.run })
  t.after(() => successor.stop())
  const c1 = submit('test:C', 'c1')
  assert.equal(await until(() => next.started.length === 1), true)
  assert.equal(status(c1), 'running')
  next.release(next.started[0])
  assert.equal(await until(() => status(c1) === 'succeeded'), true)
  await successor.stop()
})

test('重启对账：先回收旧执行的资源并确认已停，才把任务记为中断并开始领取', async (t) => {
  const { store, submit, status } = await openQueue(t)
  /* 上一个 Worker 在执行途中崩溃：租约里的进程已不存在，任务仍是 running */
  const stale = submit('test:A', 'stale')
  store.acquireLease({ workerId: 'old', pid: process.pid })
  const abandoned = store.claimNext({ workerId: 'old', globalSlots: 2, userSlots: 1 })
  assert.equal(abandoned.id, stale.id)
  assert.equal(status(stale), 'running')
  store.db.prepare('UPDATE worker_lease SET pid=? WHERE id=1').run(DEAD_PID)
  const queued = submit('test:B', 'after-restart')

  const order = []
  let reclaims = 0
  const reclaim = async (runId) => {
    order.push(`reclaim:${runId}`)
    /* 第一次回收没能确认容器已停 */
    if (++reclaims === 1) throw new Error('仍有 1 个资源残留')
  }
  const fake = controlled()
  const execute = async (job, control) => {
    order.push(`execute:${job.taskId}`)
    return fake.run(job, control)
  }
  const worker = await runTaskWorker({ store, ...settings, execute, reclaim })
  t.after(() => worker.stop())
  assert.equal(await until(() => fake.started.length === 1), true)

  assert.deepEqual(order.slice(0, 3), [`reclaim:${abandoned.runId}`, `reclaim:${abandoned.runId}`, `execute:${queued.id}`])
  assert.equal(status(stale), 'interrupted')
  assert.equal(store.get('test:A', stale.id).error, 'Worker 重启，执行中断')
  assert.equal(store.lease().workerId, worker.workerId)
  fake.release(fake.started[0])
  assert.equal(await until(() => status(queued) === 'succeeded'), true)
  await worker.stop()
})

test('同一台机器同一时间只有一个 Worker；租约丢失后进行中的执行被撤销，且写不回终态', async (t) => {
  const { store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const late = lateSuccess()
  const worker = await runTaskWorker({ store, ...settings, execute: late.run })
  assert.equal(await until(() => status(a1) === 'running'), true)
  await assert.rejects(runTaskWorker({ store, ...settings, execute: late.run, reclaim: async () => {} }), (error) => error instanceof QueueError && error.code === 'CONFLICT')

  /* 租约被别人拿走：本进程的下一次心跳发现后立即停手 */
  store.db.prepare("UPDATE worker_lease SET worker_id='other', pid=? WHERE id=1").run(DEAD_PID)
  assert.equal(await Promise.race([worker.done.then(() => 'done'), sleep(3000).then(() => 'timeout')]), 'done')
  /* 任务仍是 running：由新的租约持有者做重启对账，旧进程不越权改写 */
  assert.equal(status(a1), 'running')
  assert.deepEqual(store.events(a1.id).map((event) => event.kind), ['task.submitted', 'task.claimed'])
  assert.equal(await until(async () => !(await exists(late.outcome().deliveryDirectory))), true, '失效尝试的成品被删除')
})

test('执行抛出异常时任务记为失败，Worker 继续处理下一个任务', async (t) => {
  const { store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const a2 = submit('test:A', 'a2')
  const run = async (job) => {
    if (job.taskId === a1.id) throw new Error('模型网关不可达')
    return delivered()
  }
  const worker = await runTaskWorker({ store, ...settings, execute: run })
  t.after(() => worker.stop())
  assert.equal(await until(() => status(a2) === 'succeeded'), true)
  assert.equal(status(a1), 'failed')
  assert.equal(store.get('test:A', a1.id).error, '模型网关不可达')
  assert.equal(store.events(a1.id).at(-1).kind, 'task.failed')
  await worker.stop()
})

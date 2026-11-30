import assert from 'node:assert/strict'
import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { LEASE_STALE_MS, QueueError, TaskStore } from '../src/task-store.ts'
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

/* 在状态目录里放一份假的检查点快照 */
async function fakeCheckpoint(dir, id) {
  const root = join(dir, 'checkpoints', id)
  await mkdir(root, { recursive: true, mode: 0o700 })
  await writeFile(join(root, 'manifest.json'), '{}', { mode: 0o600 })
  return root
}

test('暂停后先确认沙箱回收再登记：首次确认失败期间不领取任何新任务，成功后才登记并继续', async (t) => {
  const { dir, store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const b1 = submit('test:B', 'b1')
  const c1 = submit('test:C', 'c1')
  const order = []
  const fake = controlled()
  const checkpoint = { ownerId: 'test:A', taskId: a1.id, attemptId: '', image: 'sha256:' + '0'.repeat(64), id: 'c'.repeat(32), digest: 'a'.repeat(64) }
  const execute = async (job, control) => {
    order.push(`execute:${job.taskId}`)
    if (job.taskId !== a1.id) return fake.run(job, control)
    /* A1 到达安全点：这时才真正写下检查点 */
    await until(() => control.pauseRequested())
    checkpoint.attemptId = job.attemptId
    await fakeCheckpoint(dir, checkpoint.id)
    return { status: 'paused', checkpoint, turnInput: '{"startedAt":1}' }
  }
  let reclaims = 0
  const reclaim = async (runId) => {
    order.push(`reclaim:${runId}`)
    /* 前三次 Docker 确认不了 */
    if (++reclaims <= 3) throw new Error('Docker 暂时不可用')
  }
  const list = async () => ({ containers: [], volumes: [] })
  /* 重试间隔放宽到 60 毫秒：三次失败约占 180 毫秒，足以在窗口内观察封锁 */
  const worker = await runTaskWorker({ store, ...settings, reconcileRetryMs: 60, execute, reclaim, list, confirmTries: 8 })
  t.after(() => worker.stop())
  assert.equal(await until(() => fake.started.length === 1 && status(a1) === 'running'), true)
  assert.equal(status(c1), 'queued', '两个名额都被占着')
  store.requestPause('test:A', a1.id)

  /* A1 已进入回收确认并受阻；在此之前两个名额都被占着，C1 本来就领不到 */
  assert.equal(await until(() => order.some((item) => item.startsWith('reclaim:'))), true, 'A1 已开始确认回收')
  /* B1 结束释放了一个名额，但 A1 的回收还确认不了：这期间 C1 有名额也不能被领取 */
  fake.release(fake.started[0])
  assert.equal(await until(() => status(b1) === 'succeeded'), true)
  await sleep(10)
  assert.equal(order.includes(`execute:${c1.id}`), false, '回收确认失败期间不领取新任务')
  assert.equal(status(c1), 'queued')
  assert.equal(status(a1), 'pausing', '确认回收之前任务仍是等待暂停，继续占着名额')
  assert.equal(await exists(join(dir, 'checkpoints', checkpoint.id)), true)

  assert.equal(await until(() => status(a1) === 'paused'), true)
  assert.equal(store.get('test:A', a1.id).checkpoint.id, checkpoint.id)
  assert.equal(store.get('test:A', a1.id).turnInput, '{"startedAt":1}')
  assert.equal(await until(() => order.includes(`execute:${c1.id}`)), true, '封锁解除后恢复领取')
  assert.equal(await exists(join(dir, 'checkpoints', checkpoint.id)), true, '被采纳的快照保留')
  /* 三次确认失败、第四次成功之前，没有任何新任务开始 */
  const firstReclaim = order.findIndex((item) => item.startsWith('reclaim:'))
  const nextStart = order.indexOf(`execute:${c1.id}`)
  assert.equal(order.slice(firstReclaim, nextStart).length, 4)
  assert.equal(order.slice(firstReclaim, nextStart).every((item) => item.startsWith('reclaim:')), true)
  for (const job of fake.started) fake.release(job)
  assert.equal(await until(() => store.active().length === 0), true)
  assert.deepEqual(store.events(a1.id).map((event) => event.kind).slice(-2), ['task.pause_requested', 'task.paused'])
  await worker.stop()
})

test('两个任务并行暂停：一个确认回收成功不能替另一个解除封锁', async (t) => {
  const { store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const b1 = submit('test:B', 'b1')
  const c1 = submit('test:C', 'c1')
  const fake = controlled()
  const order = []
  const ref = (job, hex) => ({ ownerId: job.ownerId, taskId: job.taskId, attemptId: job.attemptId, image: 'sha256:x', id: hex.repeat(32), digest: 'a'.repeat(64) })
  /* 定序：B 先进入回收并受阻，A 才从安全点返回。在此之前两个名额都被占着，C1 本来就领不到 */
  const execute = async (job, control) => {
    order.push(`execute:${job.taskId}`)
    if (job.taskId === b1.id) {
      await until(() => control.pauseRequested())
      return { status: 'paused', checkpoint: ref(job, 'b'), turnInput: '{}' }
    }
    if (job.taskId === a1.id) {
      await until(() => control.pauseRequested())
      await until(() => order.includes(`reclaim:${runOf.b1}`))
      return { status: 'paused', checkpoint: ref(job, 'a'), turnInput: '{}' }
    }
    return fake.run(job, control)
  }
  /* B 的回收一直确认不了；A 的一次就成功 */
  const runOf = {}
  const reclaim = async (runId) => {
    order.push(`reclaim:${runId}`)
    if (runId === runOf.b1) throw new Error('Docker 暂时不可用')
  }
  const list = async () => ({ containers: [], volumes: [] })
  const worker = await runTaskWorker({ store, ...settings, reconcileRetryMs: 30, execute, reclaim, list, confirmTries: 6 })
  t.after(() => worker.stop())
  assert.equal(await until(() => status(a1) === 'running' && status(b1) === 'running'), true)
  runOf.a1 = store.get('test:A', a1.id).runId
  runOf.b1 = store.get('test:B', b1.id).runId
  store.requestPause('test:A', a1.id)
  store.requestPause('test:B', b1.id)
  /* A 的暂停登记完成、释放了一个名额，但 B 的回收仍确认不了：C1 有名额也不能被领取 */
  assert.equal(await until(() => status(a1) === 'paused'), true)
  await sleep(40)
  assert.equal(order.includes(`execute:${c1.id}`), false, '另一个暂停还没确认回收，仍然不能领取新任务')
  assert.equal(status(c1), 'queued')
  assert.equal(store.active().length, 1, '只有 B 还占着名额')
  /* B 的回收始终确认不了：重试用尽后 Worker 停机，B 保持原状 */
  assert.equal(await until(async () => (await worker.failure) !== null, 8000), true)
  assert.match(await worker.failure, /回收得不到确认/)
  assert.equal(status(b1), 'pausing')
  assert.equal(status(c1), 'queued')
})

test('取消先于暂停登记：按取消收尾，没被采纳的快照回收', async (t) => {
  const { dir, store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const checkpoint = { ownerId: 'test:A', taskId: a1.id, attemptId: '', image: 'sha256:' + '0'.repeat(64), id: 'd'.repeat(32), digest: 'a'.repeat(64) }
  const root = join(dir, 'checkpoints', checkpoint.id)
  const execute = async (job) => {
    await fakeCheckpoint(dir, checkpoint.id)
    /* runner 已在安全点停下；在 Worker 登记之前，用户取消了任务 */
    checkpoint.attemptId = job.attemptId
    store.requestPause('test:A', job.taskId)
    store.requestCancel('test:A', job.taskId)
    return { status: 'paused', checkpoint, turnInput: '{}' }
  }
  const worker = await runTaskWorker({ store, ...settings, execute, reclaim: async () => {}, list: async () => ({ containers: [], volumes: [] }) })
  t.after(() => worker.stop())
  assert.equal(await until(() => status(a1) === 'cancelled'), true)
  assert.equal(await exists(root), false, '取消胜出，快照没有被采纳，已回收')
  assert.equal(store.get('test:A', a1.id).checkpoint, null)
  assert.equal(store.events(a1.id).at(-1).kind, 'task.cancelled')
  await worker.stop()
})

test('续跑的尝试重复取数：成品不登记并回收，原检查点保留，可以再次续跑', async (t) => {
  const { dir, store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const checkpoint = { ownerId: 'test:A', taskId: a1.id, attemptId: 'old', image: 'sha256:' + '0'.repeat(64), id: 'e'.repeat(32), digest: 'a'.repeat(64) }
  await fakeCheckpoint(dir, checkpoint.id)
  store.acquireLease({ workerId: 'w0', pid: process.pid })
  const first = store.claimNext({ workerId: 'w0', globalSlots: 2, userSlots: 1 })
  checkpoint.attemptId = first.attemptId
  store.requestPause('test:A', a1.id)
  store.commitPause({ taskId: a1.id, attemptId: first.attemptId, workerId: 'w0', checkpoint, turnInput: '{"startedAt":7}' })
  store.releaseLease('w0')
  assert.equal(store.resume('test:A', a1.id).status, 'queued')

  const produced = await mkdtemp(join(tmpdir(), 'plaza-fake-delivery-'))
  let seen = null
  const execute = async (job) => {
    seen = job
    return { status: 'failed', error: '续跑时重复读取了岗位数据，成品不登记', deliveryDirectory: produced }
  }
  const worker = await runTaskWorker({ store, ...settings, execute, reclaim: async () => {}, list: async () => ({ containers: [], volumes: [] }) })
  t.after(() => worker.stop())
  assert.equal(await until(() => status(a1) !== 'queued' && status(a1) !== 'running'), true)
  /* 续跑只用任务库里的东西：检查点引用与原回合输入 */
  assert.equal(seen.checkpoint.id, checkpoint.id)
  assert.equal(seen.turnInput, '{"startedAt":7}')
  assert.equal(seen.ownerId, 'test:A')
  assert.equal(status(a1), 'failed')
  assert.equal(await until(async () => !(await exists(produced))), true, '没被采纳的成品回收')
  assert.equal(await exists(join(dir, 'checkpoints', checkpoint.id)), true, '原检查点保留')
  assert.equal(store.resume('test:A', a1.id).status, 'queued', '可以再次手动续跑')
  await worker.stop()
})

test('启动时清扫无人引用的快照与保存到一半的残留；仍被引用的保留', async (t) => {
  const { dir, store, submit } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  const kept = { ownerId: 'test:A', taskId: a1.id, attemptId: 'x', image: 'sha256:' + '0'.repeat(64), id: '1'.repeat(32), digest: 'a'.repeat(64) }
  await fakeCheckpoint(dir, kept.id)
  const orphan = await fakeCheckpoint(dir, '2'.repeat(32))
  const pending = await fakeCheckpoint(dir, '.pending-orphan')
  store.acquireLease({ workerId: 'w0', pid: process.pid })
  const claimed = store.claimNext({ workerId: 'w0', globalSlots: 2, userSlots: 1 })
  kept.attemptId = claimed.attemptId
  store.requestPause('test:A', a1.id)
  store.commitPause({ taskId: a1.id, attemptId: claimed.attemptId, workerId: 'w0', checkpoint: kept, turnInput: '{}' })
  // 模拟已暂停任务终止后，API 在清理旧检查点引用前退出。
  const cancelled = submit('test:B', 'b1')
  const second = store.claimNext({ workerId: 'w0', globalSlots: 2, userSlots: 1 })
  const unused = { ...kept, id: '3'.repeat(32), ownerId: 'test:B', taskId: cancelled.id, attemptId: second.attemptId }
  const unusedPath = await fakeCheckpoint(dir, unused.id)
  store.requestPause('test:B', cancelled.id)
  store.commitPause({ taskId: cancelled.id, attemptId: second.attemptId, workerId: 'w0', checkpoint: unused, turnInput: '{}' })
  store.requestCancel('test:B', cancelled.id)
  store.releaseLease('w0')
  const worker = await runTaskWorker({ store, ...settings, execute: async () => ({ status: 'failed', error: 'x' }), reclaim: async () => {}, list: async () => ({ containers: [], volumes: [] }) })
  t.after(() => worker.stop())
  assert.equal(await until(async () => !(await exists(orphan)) && !(await exists(pending))), true)
  assert.equal(await exists(join(dir, 'checkpoints', kept.id)), true)
  assert.equal(store.get('test:A', a1.id).status, 'paused')
  assert.equal(store.get('test:B', cancelled.id).checkpoint, null)
  assert.equal(await exists(unusedPath), false)
  await worker.stop()
})

test('启动对账慢于租约有效时长：写终态之前续租约，中断状态仍能写入任务库', async (t) => {
  const { store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  store.acquireLease({ workerId: 'old', pid: process.pid })
  assert.equal(store.claimNext({ workerId: 'old', globalSlots: 2, userSlots: 1 })?.id, a1.id)
  store.db.prepare('UPDATE worker_lease SET pid=? WHERE id=1').run(DEAD_PID)
  /* 只在本测试进程里拨快时钟：回收一步就过去二十秒 */
  const realNow = Date.now
  let offset = 0
  Date.now = () => realNow() + offset
  t.after(() => {
    Date.now = realNow
  })
  const reclaim = async () => {
    offset += LEASE_STALE_MS + 5000
  }
  const worker = await runTaskWorker({ store, ...settings, reclaim, list: async () => ({ containers: [], volumes: [] }), execute: async () => ({ status: 'failed', error: 'x' }) })
  t.after(() => worker.stop())
  assert.equal(status(a1), 'interrupted', '对账耗时超过租约时长，中断状态仍然写入')
  assert.equal(store.active().length, 0, '名额被释放')
  Date.now = realNow
  await worker.stop()
})

test('启动对账写不进终态时停机报错，不让任务悄悄占着名额', async (t) => {
  const { store, submit, status } = await openQueue(t)
  const a1 = submit('test:A', 'a1')
  store.acquireLease({ workerId: 'old', pid: process.pid })
  store.claimNext({ workerId: 'old', globalSlots: 2, userSlots: 1 })
  store.db.prepare('UPDATE worker_lease SET pid=? WHERE id=1').run(DEAD_PID)
  const worker = await runTaskWorker({ store, ...settings, reclaim: async () => {}, list: async () => ({ containers: [], volumes: [] }), execute: async () => ({ status: 'failed', error: 'x' }) })
  /* 对账成功之后、通道开始之前，租约被别人拿走：之后的续租约失败，Worker 必须停下 */
  store.db.prepare("UPDATE worker_lease SET worker_id='other', pid=? WHERE id=1").run(DEAD_PID)
  assert.equal(await Promise.race([worker.done.then(() => 'done'), sleep(3000).then(() => 'timeout')]), 'done')
  assert.equal(await worker.failure, null)
  assert.equal(status(a1), 'interrupted')
})

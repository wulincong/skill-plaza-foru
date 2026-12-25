import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { LEASE_STALE_MS, QueueError, TaskStore } from '../src/task-store.ts'

const TEXT = '广东省人工智能产业人才需求，供高职院校专业负责人阅读'
const ALIVE = process.pid
const DEAD = 0x7ffffffe

/* 多个连接对应同一台机器上的多个进程（API 与 Worker，或并发的领取方） */
async function openStores(t, count = 1) {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-task-store-'))
  const stores = Array.from({ length: count }, () => TaskStore.open(dir))
  t.after(() => {
    stores.forEach((store) => store.close())
    return rm(dir, { recursive: true, force: true })
  })
  return stores
}

function lease(store, workerId = 'w1') {
  assert.equal(store.acquireLease({ workerId, pid: ALIVE }), 'acquired')
  return { workerId, globalSlots: 2, userSlots: 1 }
}

const submit = (store, owner, requestId, text = TEXT) => store.submit({ ownerId: owner, requestId, skill: 'wechat-report', requestText: text }).task

test('提交是幂等的：同一所有者的同一 requestId 只建一个任务，输入不同则冲突', async (t) => {
  const [store, other] = await openStores(t, 2)
  const first = store.submit({ ownerId: 'test:A', requestId: 'plan-1', skill: 'wechat-report', requestText: TEXT })
  assert.equal(first.created, true)
  assert.equal(first.task.status, 'queued')
  assert.equal(first.task.lastSeq, 1)

  const replay = other.submit({ ownerId: 'test:A', requestId: 'plan-1', skill: 'wechat-report', requestText: `  ${TEXT}\n` })
  assert.equal(replay.created, false)
  assert.equal(replay.task.id, first.task.id)
  assert.equal(store.list('test:A').length, 1)

  assert.throws(() => other.submit({ ownerId: 'test:A', requestId: 'plan-1', skill: 'wechat-report', requestText: '换一个选题' }), (error) => error instanceof QueueError && error.code === 'CONFLICT' && error.status === 409)
  /* requestId 的唯一范围是所有者：别人用同一个 requestId 互不影响 */
  assert.equal(submit(store, 'test:B', 'plan-1').ownerId, 'test:B')
})

test('任务输入不合法时在提交处拒绝，不落库', async (t) => {
  const [store] = await openStores(t)
  const bad = (input) => assert.throws(() => store.submit(input), (error) => error instanceof QueueError && error.status === 400)
  bad({ ownerId: '', requestId: 'r', skill: 'wechat-report', requestText: TEXT })
  bad({ ownerId: 'test:A', requestId: '有 空格', skill: 'wechat-report', requestText: TEXT })
  bad({ ownerId: 'test:A', requestId: 'x'.repeat(129), skill: 'wechat-report', requestText: TEXT })
  bad({ ownerId: 'test:A', requestId: 'r', skill: '../invalid', requestText: TEXT })
  bad({ ownerId: 'test:A', requestId: 'r', skill: 'wechat-report', requestText: '   ' })
  bad({ ownerId: 'test:A', requestId: 'r', skill: 'wechat-report', requestText: '长'.repeat(12001) })
  assert.deepEqual(store.list('test:A'), [])
})

test('任务、输入与事件在重新打开后仍在', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-task-store-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const task = submit(TaskStore.open(dir), 'test:A', 'persist')
  const reopened = TaskStore.open(dir)
  t.after(() => reopened.close())
  const found = reopened.get('test:A', task.id)
  assert.equal(found.requestText, TEXT)
  assert.equal(found.inputHash, task.inputHash)
  assert.deepEqual(reopened.events(task.id).map((event) => event.kind), ['task.submitted'])
})

test('所有入口都按所有者过滤：别人的任务与不存在的任务没有区别', async (t) => {
  const [store] = await openStores(t)
  const task = submit(store, 'test:A', 'mine')
  assert.equal(store.get('test:B', task.id), null)
  assert.equal(store.requestCancel('test:B', task.id), null)
  assert.deepEqual(store.list('test:B'), [])
  assert.equal(store.get('test:A', 'task-missing'), null)
  assert.equal(store.get('test:A', task.id).id, task.id)
  assert.equal(store.requestCancel('test:A', 'task-missing'), null)
})

test('领取受全局与单人名额约束，名额释放后排队任务被自动领取', async (t) => {
  const [store] = await openStores(t)
  const options = lease(store)
  const a1 = submit(store, 'test:A', 'a1')
  const b1 = submit(store, 'test:B', 'b1')
  submit(store, 'test:A', 'a2')
  submit(store, 'test:B', 'b2')
  /* B2 的提交时间最晚但 B 的名额在 B1 结束后最先空出 */
  const first = store.claimNext(options)
  const second = store.claimNext(options)
  assert.deepEqual([first.ownerId, second.ownerId].sort(), ['test:A', 'test:B'])
  assert.equal(first.status, 'running')
  assert.match(first.runId, /^run-[a-z0-9]+-[a-f0-9]{8}$/)
  assert.match(first.attemptId, /^[a-f0-9]{24}$/)
  assert.equal(store.claimNext(options), null)
  assert.equal(store.get('test:A', a1.id).status === 'running' || store.get('test:B', b1.id).status === 'running', true)

  store.finish({ taskId: first.id, attemptId: first.attemptId, workerId: 'w1', status: 'succeeded' })
  const third = store.claimNext(options)
  assert.equal(third.ownerId, first.ownerId, '空出的名额交给同一所有者的下一个任务')
  /* B 还有一个名额被占：B 的另一个任务不能同时运行，即使全局还有空位 */
  store.finish({ taskId: second.id, attemptId: second.attemptId, workerId: 'w1', status: 'failed', error: 'x' })
  const fourth = store.claimNext(options)
  assert.equal(fourth.ownerId, second.ownerId)
  assert.equal(store.active().length, 2)
  assert.equal(store.claimNext(options), null)
})

test('回归：某人排队 505 个任务时，其他人的任务仍能被领取', async (t) => {
  const stores = await openStores(t, 5)
  const [store] = stores
  const options = lease(store)
  for (let index = 1; index <= 505; index++) submit(store, 'test:A', `a-${String(index).padStart(4, '0')}`)
  const b1 = submit(store, 'test:B', 'b1')
  /* 五个连接轮流领取，直到都领不到为止 */
  const claimed = []
  for (let round = 0; round < 4; round++) {
    for (const connection of stores) {
      const task = connection.claimNext({ ...options, globalSlots: 2 })
      if (task) claimed.push(task.requestId)
    }
  }
  assert.deepEqual(claimed, ['a-0001', 'b1'])
  assert.equal(store.get('test:B', b1.id).status, 'running')
  assert.equal(store.active().length, 2)
  assert.equal(store.hasQueued(), true)
})

test('没有活动租约的 Worker 不能领取，也不能写进度事件或终态', async (t) => {
  const [store] = await openStores(t)
  submit(store, 'test:A', 'a1')
  assert.throws(() => store.claimNext({ workerId: 'w1', globalSlots: 2, userSlots: 1 }), (error) => error instanceof QueueError && error.code === 'CONFLICT')

  const task = store.claimNext(lease(store))
  const fenced = (call) => {
    assert.equal(store.appendEvent({ taskId: task.id, attemptId: task.attemptId, workerId: 'w2', kind: 'task.phase', payload: {} }), null)
    assert.equal(store.finish({ taskId: task.id, attemptId: task.attemptId, workerId: 'w2', status: 'succeeded', result: { outcome: 'delivered' } }), null)
    assert.equal(store.interrupt(task.id, task.attemptId, 'w2', 'x'), null)
    assert.throws(() => store.claimNext({ workerId: 'w2', globalSlots: 2, userSlots: 1 }), /没有活动租约/)
    call?.()
  }
  fenced()
  assert.equal(store.get('test:A', task.id).status, 'running')
  assert.equal(store.get('test:A', task.id).result, null)

  /* 租约是自己的，但尝试号不对（例如上一次已被取代的执行）同样被拒 */
  assert.equal(store.appendEvent({ taskId: task.id, attemptId: 'f'.repeat(24), workerId: 'w1', kind: 'task.phase', payload: {} }), null)
  assert.equal(store.finish({ taskId: task.id, attemptId: 'f'.repeat(24), workerId: 'w1', status: 'failed' }), null)
})

test('租约超过约定时长没有续约，持有者自己的写入也被拒绝，续约后恢复', async (t) => {
  const [store] = await openStores(t)
  submit(store, 'test:A', 'a1')
  const task = store.claimNext(lease(store))
  store.db.prepare('UPDATE worker_lease SET heartbeat_at=? WHERE id=1').run(Date.now() - LEASE_STALE_MS - 1)
  assert.throws(() => store.claimNext({ workerId: 'w1', globalSlots: 2, userSlots: 1 }), /没有活动租约/)
  assert.equal(store.appendEvent({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', kind: 'task.tool', payload: { tool: 'bash' } }), null)
  assert.equal(store.finish({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', status: 'succeeded' }), null)
  assert.equal(store.get('test:A', task.id).status, 'running')

  assert.equal(store.renewLease('w1'), true)
  assert.equal(typeof store.appendEvent({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', kind: 'task.tool', payload: { tool: 'bash' } }), 'number', '续约后同一个尝试的进度重新可以写入')
  assert.equal(store.finish({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', status: 'succeeded' }).status, 'succeeded')
})

test('租约只在旧进程确认退出后易主；易主后旧 Worker 的迟到回执不能覆盖新结果', async (t) => {
  const [store] = await openStores(t)
  submit(store, 'test:A', 'a1')
  assert.equal(store.acquireLease({ workerId: 'old', pid: ALIVE }), 'acquired')
  assert.equal(store.acquireLease({ workerId: 'new', pid: ALIVE }), 'busy')
  const task = store.claimNext({ workerId: 'old', globalSlots: 2, userSlots: 1 })
  assert.equal(task.status, 'running')
  /* 旧进程还活着时，即使它的心跳已经过期也不接管 */
  store.db.prepare('UPDATE worker_lease SET heartbeat_at=? WHERE id=1').run(Date.now() - LEASE_STALE_MS * 10)
  assert.equal(store.acquireLease({ workerId: 'new', pid: ALIVE }), 'busy')

  /* 旧进程退出：新 Worker 接管，确认容器已回收后把旧尝试记为中断 */
  store.db.prepare('UPDATE worker_lease SET pid=? WHERE id=1').run(DEAD)
  assert.equal(store.acquireLease({ workerId: 'new', pid: ALIVE }), 'acquired')
  assert.equal(store.lease().workerId, 'new')
  assert.equal(store.renewLease('old'), false)

  assert.equal(store.appendEvent({ taskId: task.id, attemptId: task.attemptId, workerId: 'old', kind: 'task.tool', payload: {} }), null)
  assert.equal(store.finish({ taskId: task.id, attemptId: task.attemptId, workerId: 'old', status: 'succeeded', result: { outcome: 'delivered' } }), null)
  assert.equal(store.interrupt(task.id, task.attemptId, 'new', 'Worker 重启，执行中断').status, 'interrupted')
  const after = store.get('test:A', task.id)
  assert.equal(after.result, null)
  assert.equal(after.error, 'Worker 重启，执行中断')
  assert.equal(store.finish({ taskId: task.id, attemptId: task.attemptId, workerId: 'old', status: 'succeeded' }), null, '终态之后的回执一律无效')
  assert.deepEqual(store.events(task.id).map((event) => event.kind), ['task.submitted', 'task.claimed', 'task.interrupted'])
})

test('取消：排队中的任务直接结束，执行中的记下请求，晚到的成功不能改回已交付', async (t) => {
  const [store] = await openStores(t)
  const options = lease(store)
  submit(store, 'test:A', 'a1')
  const queued = submit(store, 'test:B', 'b1')
  assert.equal(store.requestCancel('test:B', queued.id).status, 'cancelled')
  assert.equal(store.claimNext(options).requestId, 'a1', '已取消的任务不会再被领取')
  assert.throws(() => store.requestCancel('test:B', queued.id), (error) => error instanceof QueueError && error.status === 409)

  const running = store.get('test:A', store.list('test:A')[0].id)
  const first = store.requestCancel('test:A', running.id)
  assert.equal(first.status, 'cancel_requested')
  assert.equal(store.requestCancel('test:A', running.id).revision, first.revision, '重复取消不重复记账')
  assert.equal(store.cancelRequested(running.id, running.attemptId), true)
  assert.equal(store.cancelRequested(running.id, 'other-attempt'), false)

  const final = store.finish({ taskId: running.id, attemptId: running.attemptId, workerId: 'w1', status: 'succeeded', result: { outcome: 'delivered' } })
  assert.equal(final.status, 'cancelled')
  assert.equal(final.result, null)
  assert.equal(final.error, '任务已取消')
  assert.equal(store.cancelRequested(running.id, running.attemptId), false)
})

test('事件按序号持久保存，游标之后才能续读；终态之后不再追加进度', async (t) => {
  const [store] = await openStores(t)
  submit(store, 'test:A', 'a1')
  const task = store.claimNext(lease(store))
  const seqs = ['task.phase', 'task.tool', 'task.phase'].map((kind, index) => store.appendEvent({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', kind, payload: { index } }))
  assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b))
  const more = ['task.tool', 'task.tool'].map((kind) => store.appendEvent({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', kind, payload: { tool: 'bash' } }))
  assert.equal(store.get('test:A', task.id).lastSeq, more[1])

  const after = store.events(task.id, seqs[1])
  assert.deepEqual(after.map((event) => event.seq), [seqs[2], ...more])
  assert.deepEqual(store.events(task.id).map((event) => event.kind), ['task.submitted', 'task.claimed', 'task.phase', 'task.tool', 'task.phase', 'task.tool', 'task.tool'])
  assert.deepEqual(store.events(task.id, 99999), [])
  assert.deepEqual(store.events('task-missing'), [])

  store.finish({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', status: 'failed', error: '模型调用失败' })
  const last = store.events(task.id).at(-1)
  assert.equal(last.kind, 'task.failed')
  assert.deepEqual(last.payload, { error: '模型调用失败' })
  assert.equal(store.appendEvent({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', kind: 'task.tool', payload: {} }), null)
})

test('回归：同一毫秒内依次提交的任务按真实提交顺序领取，不按任务编号的随机后缀', async (t) => {
  const [store] = await openStores(t)
  /* 时钟不动：创建时间完全相同，任务编号只差一个随机后缀 */
  const realNow = Date.now
  Date.now = () => 1_800_000_000_000
  const submitted = Array.from({ length: 15 }, (_item, index) => submit(store, 'test:A', `req-${index}`))
  Date.now = realNow
  assert.equal(new Set(submitted.map((task) => task.id.slice(-8))).size, 15, '随机后缀各不相同')
  assert.deepEqual(submitted.map((task) => task.createdAt), Array(15).fill(1_800_000_000_000))
  assert.equal(submitted.every((task, index) => index === 0 || task.submitSeq > submitted[index - 1].submitSeq), true)

  const options = lease(store)
  const order = []
  for (let index = 0; index < 15; index++) {
    const task = store.claimNext(options)
    order.push(task.requestId)
    store.finish({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', status: 'succeeded' })
  }
  assert.deepEqual(order, submitted.map((task) => task.requestId))
  assert.equal(store.claimNext(options), null)
  assert.deepEqual(store.list('test:A', 200).map((task) => task.requestId), submitted.map((task) => task.requestId).reverse())
})

test('早期建成的任务库在打开时补上提交次序，原有任务仍按提交顺序领取', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-task-store-legacy-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'queue.sqlite')
  const legacy = new DatabaseSync(file)
  legacy.exec(`
    CREATE TABLE task (
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, request_id TEXT NOT NULL, skill TEXT NOT NULL, request_text TEXT NOT NULL,
      input_hash TEXT NOT NULL, status TEXT NOT NULL, attempt_id TEXT, run_id TEXT, worker_id TEXT,
      revision INTEGER NOT NULL DEFAULT 0, cancel_requested_at INTEGER, error TEXT, result TEXT,
      created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER, last_seq INTEGER NOT NULL DEFAULT 0
    );
    CREATE UNIQUE INDEX task_request ON task(owner_id, request_id);
    CREATE TABLE task_event (seq INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT NOT NULL REFERENCES task(id), at INTEGER NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL);
    CREATE TABLE worker_lease (id INTEGER PRIMARY KEY CHECK(id=1), worker_id TEXT NOT NULL, pid INTEGER NOT NULL, started_at INTEGER NOT NULL, heartbeat_at INTEGER NOT NULL);
  `)
  /* 三条任务创建时间相同，编号的随机后缀顺序与提交顺序相反 */
  const rows = [['task-legacy-9f', 'first', 1], ['task-legacy-5a', 'second', 2], ['task-legacy-1c', 'third', 3]]
  for (const [id, requestId, seq] of rows) {
    legacy.prepare("INSERT INTO task (id, owner_id, request_id, skill, request_text, input_hash, status, created_at, last_seq) VALUES (?, 'test:A', ?, 'wechat-report', ?, 'h', 'queued', 1000, ?)").run(id, requestId, TEXT, seq)
    legacy.prepare("INSERT INTO task_event (seq, task_id, at, kind, payload) VALUES (?, ?, 1000, 'task.submitted', '{}')").run(seq, id)
  }
  legacy.close()

  const [store, other] = [TaskStore.open(dir), TaskStore.open(dir)]
  t.after(() => [store, other].forEach((item) => item.close()))
  assert.deepEqual(store.list('test:A', 10).map((task) => task.requestId), ['third', 'second', 'first'])
  assert.deepEqual(store.list('test:A', 10).map((task) => task.submitSeq).reverse(), [1, 2, 3])
  const options = lease(store)
  const order = []
  for (let index = 0; index < 3; index++) {
    const task = other.claimNext(options)
    order.push(task.requestId)
    store.finish({ taskId: task.id, attemptId: task.attemptId, workerId: 'w1', status: 'succeeded' })
  }
  assert.deepEqual(order, ['first', 'second', 'third'])
})

test('停止接单跨进程生效，允许原请求回读和已领取任务收尾', async t => {
  const [api, worker] = await openStores(t, 2)
  const claim = lease(worker)
  const first = submit(api, 'A', 'one')
  const running = worker.claimNext(claim)
  const second = submit(api, 'B', 'two')
  api.setDraining(true)
  assert(worker.isDraining())
  assert.equal(submit(api, 'A', 'one').id, first.id)
  assert.throws(() => submit(api, 'A', 'three'), { code: 'UNAVAILABLE' })
  assert.equal(worker.claimNext(claim), null)
  assert.equal(worker.finish({ taskId: first.id, workerId: 'w1', attemptId: running.attemptId, status: 'succeeded' }).status, 'succeeded')
  assert.equal(api.get('B', second.id).status, 'queued')
  api.setDraining(false)
  assert.equal(worker.claimNext(claim).id, second.id)
})

const ref = (task, attemptId, id = 'f'.repeat(32)) => ({ ownerId: task.ownerId, taskId: task.id, attemptId, image: 'sha256:' + '0'.repeat(64), id, digest: 'a'.repeat(64) })

async function pausedTask(t) {
  const stores = await openStores(t, 2)
  const [store] = stores
  const task = submit(store, 'test:A', 'a1')
  const options = lease(store)
  const claimed = store.claimNext(options)
  assert.equal(store.requestPause('test:A', task.id).status, 'pausing')
  return { store, other: stores[1], task, options, claimed, checkpoint: ref(task, claimed.attemptId) }
}

test('暂停：排队中的任务立即暂停且不占名额；执行中的任务由持有租约的当前尝试提交检查点', async (t) => {
  const { store, task, options, claimed, checkpoint } = await pausedTask(t)
  const queued = submit(store, 'test:A', 'a2')
  assert.equal(store.requestPause('test:A', queued.id).status, 'paused')
  assert.equal(store.hasQueued(), false, '暂停的排队任务不会再被领取')
  assert.equal(store.requestPause('test:A', queued.id).revision, store.get('test:A', queued.id).revision, '重复暂停不重复记账')
  assert.equal(store.requestCancel('test:A', queued.id).status, 'cancelled', '暂停中的任务可以终止')
  assert.equal(store.requestPause('test:B', task.id), null)
  assert.equal(store.pauseRequested(task.id, claimed.attemptId), true)
  assert.equal(store.pauseRequested(task.id, 'f'.repeat(24)), false)

  /* 提交检查点的围栏：别的 Worker、别的任务或别的尝试的检查点都不行 */
  const commit = (change) => store.commitPause({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w1', checkpoint, turnInput: '{"startedAt":1}', ...change })
  assert.equal(commit({ workerId: 'w2' }), null)
  assert.equal(commit({ checkpoint: { ...checkpoint, taskId: queued.id } }), null)
  assert.equal(commit({ checkpoint: { ...checkpoint, attemptId: 'f'.repeat(24) } }), null)
  assert.equal(commit({ turnInput: '' }), null)
  assert.equal(store.get('test:A', task.id).status, 'pausing')

  const committed = commit({})
  assert.equal(committed.task.status, 'paused')
  assert.equal(committed.task.checkpoint.id, checkpoint.id)
  assert.equal(committed.task.turnInput, '{"startedAt":1}')
  assert.equal(committed.task.phase, 'paused')
  assert.equal(committed.previous, null)
  assert.equal(store.active().length, 0, '暂停的任务不占名额')
  assert.deepEqual(store.events(task.id).map((event) => event.kind), ['task.submitted', 'task.claimed', 'task.pause_requested', 'task.paused'])
  assert.deepEqual(store.events(task.id).at(-1).payload, { stage: 'safe-point', checkpoint: checkpoint.id })

  /* 暂停之后旧尝试写不回任何东西 */
  assert.equal(store.finish({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w1', status: 'succeeded', result: { outcome: 'delivered' } }), null)
  assert.equal(store.appendEvent({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w1', kind: 'task.tool', payload: {} }), null)
  assert.equal(store.get('test:A', task.id).result, null)
  assert.equal(store.get('test:A', task.id).status, 'paused')
  void options
})

test('暂停与完成、取消竞争：完成先到则任务正常完成，取消一旦提出则提交暂停被拒', async (t) => {
  const { store, task, claimed, checkpoint } = await pausedTask(t)
  /* 暂停请求之后执行已经走过了所有安全点并交付：任务正常完成 */
  assert.equal(store.finish({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w1', status: 'succeeded', result: { outcome: 'delivered' } }).status, 'succeeded')
  assert.equal(store.commitPause({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w1', checkpoint, turnInput: '{}' }), null)

  const other = submit(store, 'test:A', 'a2')
  const second = store.claimNext({ workerId: 'w1', globalSlots: 2, userSlots: 1 })
  assert.equal(second.id, other.id)
  assert.equal(store.requestPause('test:A', other.id).status, 'pausing')
  assert.equal(store.requestCancel('test:A', other.id).status, 'cancel_requested')
  assert.equal(store.commitPause({ taskId: other.id, attemptId: second.attemptId, workerId: 'w1', checkpoint: ref(other, second.attemptId), turnInput: '{}' }), null, '取消胜出，检查点不登记')
  const final = store.finish({ taskId: other.id, attemptId: second.attemptId, workerId: 'w1', status: 'succeeded', result: { outcome: 'delivered' } })
  assert.equal(final.status, 'cancelled')
  assert.equal(final.result, null)
  assert.throws(() => store.requestPause('test:A', other.id), (error) => error instanceof QueueError && error.status === 409)
  assert.throws(() => store.resume('test:A', task.id), (error) => error instanceof QueueError && error.status === 409)
})

test('续跑：已暂停的任务带着检查点与原回合输入重新排队；重复续跑、排队与执行中续跑都不多建尝试', async (t) => {
  const { store, other, task, options, claimed, checkpoint } = await pausedTask(t)
  assert.equal(store.commitPause({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w1', checkpoint, turnInput: '{"startedAt":1,"requestText":"报告"}' }).task.status, 'paused')
  const resumed = store.resume('test:A', task.id)
  assert.equal(resumed.status, 'queued')
  assert.equal(resumed.resumes, 1)
  assert.equal(resumed.checkpoint.id, checkpoint.id)
  assert.equal(resumed.turnInput, '{"startedAt":1,"requestText":"报告"}')
  assert.equal(store.resume('test:A', task.id).revision, resumed.revision, '排队中重复续跑：原样返回')
  assert.equal(store.resume('test:B', task.id), null)
  assert.equal(store.hasQueued(), true)

  const again = other.claimNext(options)
  assert.equal(again.id, task.id)
  assert.notEqual(again.attemptId, claimed.attemptId, '续跑是一次新的尝试')
  assert.notEqual(again.runId, claimed.runId, '续跑用新的运行编号，对应新的容器')
  assert.equal(again.checkpoint.id, checkpoint.id, '检查点沿用')
  assert.equal(again.resumes, 1)
  assert.equal(store.events(task.id).at(-2).kind, 'task.resumed')
  assert.deepEqual(store.events(task.id).at(-1).payload.resumed, true)
  assert.equal(store.resume('test:A', task.id).status, 'running', '执行中续跑：原样返回，不多建尝试')
  assert.equal(store.resume('test:A', task.id).attemptId, again.attemptId)
  assert.equal(store.active().length, 1)
})

test('中断之后：手里仍有检查点的任务可以续跑；第一个检查点之前中断的不能续跑', async (t) => {
  const { store, task, options, claimed, checkpoint } = await pausedTask(t)
  /* 从未暂停过的任务在第一个检查点之前中断：没有可续跑的东西 */
  const first = submit(store, 'test:B', 'no-checkpoint')
  const solo = store.claimNext({ workerId: 'w1', globalSlots: 2, userSlots: 1 })
  assert.equal(solo.id, first.id)
  store.interrupt(first.id, solo.attemptId, 'w1', 'Worker 重启，执行中断')
  assert.throws(() => store.resume('test:B', first.id), /第一个检查点之前中断/)
  assert.equal(store.get('test:B', first.id).status, 'interrupted')

  store.commitPause({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w1', checkpoint, turnInput: '{}' })
  store.resume('test:A', task.id)
  const again = store.claimNext(options)
  assert.equal(again.id, task.id)
  /* 续跑的尝试在完成之前 Worker 失联：重启对账把它记为中断，检查点仍在，可以再次续跑 */
  assert.equal(store.interrupt(task.id, again.attemptId, 'w1', 'Worker 重启，执行中断').status, 'interrupted')
  assert.equal(store.get('test:A', task.id).checkpoint.id, checkpoint.id)
  assert.equal(store.resume('test:A', task.id).status, 'queued')
  assert.equal(store.get('test:A', task.id).resumes, 2)
  assert.equal(store.claimNext(options).id, task.id)
})

test('任务结束后清掉检查点引用；清扫时只保留仍被引用的检查点', async (t) => {
  const { store, task, options, claimed, checkpoint } = await pausedTask(t)
  store.commitPause({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w1', checkpoint, turnInput: '{}' })
  assert.equal(store.clearCheckpoint(task.id, checkpoint.id), false, '已暂停的任务还要续跑，检查点保留')
  assert.deepEqual(store.checkpointIds(), [checkpoint.id])
  store.resume('test:A', task.id)
  const again = store.claimNext(options)
  store.finish({ taskId: task.id, attemptId: again.attemptId, workerId: 'w1', status: 'succeeded' })
  assert.equal(store.clearCheckpoint(task.id, 'c'.repeat(32)), false, '编号不符不清')
  assert.equal(store.clearCheckpoint(task.id, checkpoint.id), true)
  assert.equal(store.get('test:A', task.id).checkpoint, null)
  assert.deepEqual(store.checkpointIds(), [])
  void options
})

test('第三步建成的任务库打开时自动补上暂停与续跑需要的列，已有任务与事件不变', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-task-store-step3-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const legacy = new DatabaseSync(join(dir, 'queue.sqlite'))
  legacy.exec(`
    CREATE TABLE task (
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, request_id TEXT NOT NULL, skill TEXT NOT NULL, request_text TEXT NOT NULL,
      input_hash TEXT NOT NULL, submit_seq INTEGER, status TEXT NOT NULL, attempt_id TEXT, run_id TEXT, worker_id TEXT,
      revision INTEGER NOT NULL DEFAULT 0, cancel_requested_at INTEGER, error TEXT, result TEXT,
      created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER, last_seq INTEGER NOT NULL DEFAULT 0
    );
    CREATE UNIQUE INDEX task_request ON task(owner_id, request_id);
    CREATE TABLE task_event (seq INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT NOT NULL REFERENCES task(id), at INTEGER NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL);
    CREATE TABLE worker_lease (id INTEGER PRIMARY KEY CHECK(id=1), worker_id TEXT NOT NULL, pid INTEGER NOT NULL, started_at INTEGER NOT NULL, heartbeat_at INTEGER NOT NULL);
  `)
  legacy.prepare("INSERT INTO task (id, owner_id, request_id, skill, request_text, input_hash, submit_seq, status, result, created_at, finished_at, last_seq) VALUES ('task-old-1', 'test:A', 'old', 'wechat-report', ?, 'h', 1, 'succeeded', '{\"outcome\":\"delivered\"}', 1000, 1001, 2)").run(TEXT)
  legacy.prepare("INSERT INTO task_event (seq, task_id, at, kind, payload) VALUES (1, 'task-old-1', 1000, 'task.submitted', '{}'), (2, 'task-old-1', 1001, 'task.succeeded', '{}')").run()
  legacy.close()
  const [store, other] = [TaskStore.open(dir), TaskStore.open(dir)]
  t.after(() => [store, other].forEach((item) => item.close()))
  const kept = store.get('test:A', 'task-old-1')
  assert.equal(kept.status, 'succeeded')
  assert.equal(kept.result.outcome, 'delivered')
  assert.equal(kept.checkpoint, null)
  assert.equal(kept.turnInput, null)
  assert.equal(kept.resumes, 0)
  assert.equal(kept.phase, null)
  assert.equal(kept.lastSeq, 2)
  assert.deepEqual(other.events('task-old-1').map((event) => event.kind), ['task.submitted', 'task.succeeded'])
  assert.throws(() => store.resume('test:A', 'task-old-1'), (error) => error instanceof QueueError && error.status === 409)
  /* 升级后的库照常接受新的提交与暂停 */
  const fresh = other.submit({ ownerId: 'test:B', requestId: 'new', skill: 'wechat-report', requestText: TEXT }).task
  assert.equal(other.requestPause('test:B', fresh.id).status, 'paused')
})

test('附件内容参与幂等校验，历史只对同一所有者和智能体开放', async t => {
  const [store] = await openStores(t)
  const file = {name:'测试.pdf',dataBase64:'YWJj'}
  const input = {ownerId:'a',requestId:'a1',requestText:'核对简历',skill:'resume-police',attachments:[file]}
  const {task} = store.submit(input)
  assert.equal(store.submit(input).created,false)
  assert.equal(JSON.stringify(task).includes(file.dataBase64),false)
  assert.throws(()=>store.submit({...input,attachments:[{...file,dataBase64:'eA=='}]}), /不同的任务内容/)
  for (const attachments of [[{...file,name:'../a.pdf'}],[file,file],[{...file,dataBase64:'!'}]]) {
    assert.throws(()=>store.submit({...input,attachments}), /附件/)
  }
  assert.throws(()=>store.context('b',task.id),/任务不存在/)
  const follow = {...input,requestId:'a2',requestText:'更正数量',previousTaskId:task.id,attachments:[]}
  assert.throws(()=>store.submit(follow),/上轮任务/)
  const running = store.claimNext(lease(store))
  store.finish({taskId:task.id,attemptId:running.attemptId,workerId:'w1',status:'succeeded',result:{turn:{finalText:'上次建议'}}})
  assert.throws(()=>store.submit({...follow,ownerId:'b'}),/上轮任务/)
  assert.throws(()=>store.submit({...follow,skill:'ai-interview'}),/上轮任务/)
  const next = store.submit(follow).task
  const ctx = store.context('a',next.id)
  assert.deepEqual(ctx.attachments,[file])
  assert.deepEqual(ctx.history,[{message:'核对简历',answer:'上次建议',runId:running.runId}])
})

test('无心跳、过期和排空时均不可接单，重新续约恢复',async t=>{
  const [store] = await openStores(t)
  assert.equal(store.readiness().ready,false)
  lease(store)
  assert.equal(store.readiness().ready,true)
  store.setDraining(true)
  assert.equal(store.readiness().ready,false)
  store.setDraining(false)
  store.db.prepare('UPDATE worker_lease SET heartbeat_at=? WHERE id=1').run(Date.now()-LEASE_STALE_MS)
  assert.equal(store.readiness().ready,false)
  assert.equal(store.renewLease('w1'),true)
  assert.equal(store.readiness().ready,true)
})

test('队列满时允许重放原请求，其他用户仍能提交',async t=>{
  const [store] = await openStores(t)
  for(let i=0;i<512;i++) submit(store,'a',String(i))
  assert.throws(()=>submit(store,'a','full'),/队列已满/)
  assert.equal(submit(store,'a','0').status,'queued')
  assert.equal(submit(store,'b','0').status,'queued')
})

test('网页对话按时间跨智能体继承原始附件，独立任务的前序链仍然隔离', async t => {
  const [db] = await openStores(t)
  const slots = lease(db)
  const ownerId = 'chat:' + 'a'.repeat(64)
  const file = {name:'测试.pdf',dataBase64:'YWJj'}
  const first = {ownerId, skill:'general', requestId:'r1', requestText:'提取简历',attachments:[file]}
  const start = db.submit(first).task
  const second = {ownerId,skill:'resume-police',requestId:'r2',requestText:'诊断这份简历',chatHistoryIds:[start.id]}
  assert.throws(()=>db.submit(second), /历史对话/)
  function finish(answer) {
    const task = db.claimNext(slots)
    db.finish({taskId:task.id,attemptId:task.attemptId,workerId:'w1',status:'succeeded',result:{turn:{finalText:answer}}})
    return task
  }
  finish('测试岗位')
  assert.throws(()=>db.submit({...second,ownerId:'chat:'+'b'.repeat(64)}), /历史对话/)
  assert.throws(()=>db.submit({...second,ownerId:'user:external'}), /历史编号/)
  assert.throws(()=>db.submit({...second,previousTaskId:start.id}), /历史编号/)
  assert.throws(()=>db.submit({...second,chatHistoryIds:[start.id,start.id]}), /历史编号/)
  assert.throws(()=>db.submit({...second,chatHistoryIds:undefined,previousTaskId:start.id}), /上轮任务/)
  const next = db.submit(second).task
  assert.deepEqual(db.context(ownerId,next.id).attachments,[file])
  assert.throws(()=>db.submit({...second,chatHistoryIds:[]}), /不同的任务内容/)
  finish('请补充证据')
  const replacement = {...file,dataBase64:'ZA=='}
  const last = db.submit({...first,requestId:'r3',attachments:[replacement],chatHistoryIds:[start.id,next.id]}).task
  const ctx = db.context(ownerId,last.id)
  assert.deepEqual(ctx.attachments,[replacement])
  assert.deepEqual(ctx.history.map(t=>[t.skill,t.message,t.answer]),[
    ['general','提取简历','测试岗位'],['resume-police','诊断这份简历','请补充证据'],
  ])
})

test('多选顺序随网页任务入队，参与幂等校验且不改变主智能体',async t=>{
  const [store] = await openStores(t)
  const ownerId='chat:'+'1'.repeat(64)
  const input={ownerId,requestId:'multi',skill:'ai-interview',requestText:'面试',skills:['ai-interview','resume-police']}
  for (const skills of [[],['general'],['resume-police','ai-interview'],['ai-interview','ai-interview'],['ai-interview','general']])
    assert.throws(()=>store.submit({...input,skills}),/组合/)
  assert.throws(()=>store.submit({...input,ownerId:'test:external'}),/组合/)
  const {task}=store.submit(input)
  assert.equal(store.submit(input).created,false)
  assert.throws(()=>store.submit({...input,skills:undefined}),/不同的任务内容/)
  assert.deepEqual(store.context(ownerId,task.id).skills,input.skills)
  assert.equal(task.skill,'ai-interview')
})

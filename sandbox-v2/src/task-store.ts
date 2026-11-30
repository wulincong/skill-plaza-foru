/* 单机任务库：SQLite 是任务、输入与事件游标的唯一权威。
   API 与 Worker 是两个进程，各自打开同一个库文件。提交、领取、取消和终态都在写事务里完成，
   事件随状态变更一起落库，所以 API 进程重启、浏览器断开都不影响任务本身。 */

import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, closeSync, mkdirSync, openSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const SKILLS = ['wechat-report'] as const
export type Skill = (typeof SKILLS)[number]

export type TaskStatus = 'queued' | 'running' | 'cancel_requested' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted'
/* 仍占用执行名额的状态 */
export const ACTIVE_STATUSES: readonly TaskStatus[] = ['running', 'cancel_requested']
export const TERMINAL_STATUSES: readonly TaskStatus[] = ['succeeded', 'failed', 'cancelled', 'interrupted']

export const QUEUE_ERROR_STATUS = { INVALID: 400, NOT_FOUND: 404, CONFLICT: 409, UNAVAILABLE: 503 } as const
export type QueueErrorCode = keyof typeof QUEUE_ERROR_STATUS

export class QueueError extends Error {
  readonly code: QueueErrorCode
  readonly status: number
  constructor(code: QueueErrorCode, message: string) {
    super(message)
    this.name = 'QueueError'
    this.code = code
    this.status = QUEUE_ERROR_STATUS[code]
  }
}

const MAX_REQUEST_TEXT = 12000
const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/
/* Worker 每隔几秒续一次租约；超过这个时长没有续约，它的领取与写入一律拒绝 */
export const LEASE_STALE_MS = 15_000

/* 一次执行结束后对用户可见的摘要：只含计数、版本与阶段，不含宿主路径 */
export interface TaskResult {
  outcome: string
  phase: string
  errors: string[]
  image: { id: string; tag: string; piVersion: string }
  model: { provider: string; modelId: string; endpointSource: string; thinking: string; actionThinking: string }
  sandbox: { containerId: string; runtime: string; user: string; readonlyRootfs: boolean; networks: string[]; mounts: string[]; shmBytes: number } | null
  attestation: { uid: string; kernel: string; nodeVersion: string } | null
  turn: { settled: boolean; reason: string | null; finalText: string; toolCalls: number; failedToolCalls: number; toolsByName: Record<string, number> }
  gateway: { modelRequests: number; talentQueries: number; rejected: number }
  delivery: { id: string; bytes: number; files: number; web: number; downloads: number } | null
  timingsMs: Record<string, number>
}

export interface Task {
  id: string
  ownerId: string
  requestId: string
  skill: Skill
  requestText: string
  inputHash: string
  /* 提交次序：提交事件的单调 seq，领取按它排队 */
  submitSeq: number
  status: TaskStatus
  attemptId: string | null
  runId: string | null
  workerId: string | null
  /* 每次状态变更加一，晚到的回执按尝试与状态核对，不按时间 */
  revision: number
  cancelRequestedAt: number | null
  error: string | null
  result: TaskResult | null
  createdAt: number
  startedAt: number | null
  finishedAt: number | null
  lastSeq: number
}

export interface TaskEvent {
  seq: number
  taskId: string
  at: number
  kind: string
  payload: unknown
}

export interface SubmitInput {
  ownerId: string
  requestId: string
  skill: Skill
  requestText: string
}

export interface ClaimOptions {
  workerId: string
  globalSlots: number
  userSlots: number
}

export interface FinishInput {
  taskId: string
  attemptId: string
  workerId: string
  status: 'succeeded' | 'failed' | 'cancelled' | 'interrupted'
  error?: string | null
  result?: TaskResult | null
}

interface TaskRow {
  id: string
  owner_id: string
  request_id: string
  skill: string
  request_text: string
  input_hash: string
  submit_seq: number | null
  status: TaskStatus
  attempt_id: string | null
  run_id: string | null
  worker_id: string | null
  revision: number
  cancel_requested_at: number | null
  error: string | null
  result: string | null
  created_at: number
  started_at: number | null
  finished_at: number | null
  last_seq: number
}

interface EventRow {
  seq: number
  task_id: string
  at: number
  kind: string
  payload: string
}

export interface WorkerLease {
  workerId: string
  pid: number
  startedAt: number
  heartbeatAt: number
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS task (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  skill TEXT NOT NULL,
  request_text TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  submit_seq INTEGER,
  status TEXT NOT NULL,
  attempt_id TEXT,
  run_id TEXT,
  worker_id TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  cancel_requested_at INTEGER,
  error TEXT,
  result TEXT,
  created_at INTEGER NOT NULL,
  started_at INTEGER,
  finished_at INTEGER,
  last_seq INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS task_request ON task(owner_id, request_id);
CREATE INDEX IF NOT EXISTS task_queue ON task(status, created_at);
CREATE INDEX IF NOT EXISTS task_owner_status ON task(owner_id, status);
CREATE TABLE IF NOT EXISTS task_event (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL REFERENCES task(id),
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS task_event_task ON task_event(task_id, seq);
CREATE TABLE IF NOT EXISTS dispatch_hold (id INTEGER PRIMARY KEY CHECK (id=1));
CREATE TABLE IF NOT EXISTS worker_lease (
  id INTEGER PRIMARY KEY CHECK(id=1),
  worker_id TEXT NOT NULL,
  pid INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  heartbeat_at INTEGER NOT NULL
);
`

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`

function invalid(message: string): never {
  throw new QueueError('INVALID', message)
}

/* 另一个 Worker 进程是否还活着：同机同用户时能直接探测；无权限探测时按活着处理 */
function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

export class TaskStore {
  readonly file: string
  private readonly db: DatabaseSync

  private constructor(file: string, db: DatabaseSync) {
    this.file = file
    this.db = db
  }

  static open(stateDir: string): TaskStore {
    mkdirSync(stateDir, { recursive: true, mode: 0o700 })
    if (process.platform !== 'win32' && (statSync(stateDir).mode & 0o077) !== 0) {
      throw new QueueError('UNAVAILABLE', '任务状态目录必须是专用的 0700 目录')
    }
    const file = join(stateDir, 'queue.sqlite')
    /* 预建日志文件并收紧权限，SQLite 沿用已有文件的权限位 */
    for (const suffix of ['-wal', '-shm']) closeSync(openSync(`${file}${suffix}`, 'a', 0o600))
    const db = new DatabaseSync(file)
    chmodSync(file, 0o600)
    db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;')
    db.exec(SCHEMA)
    const store = new TaskStore(file, db)
    store.migrateSubmitSeq()
    return store
  }

  close(): void {
    this.db.close()
  }

  /* 早期建成的库没有提交次序列：按各自的提交事件补齐。放进写事务，两个进程同时打开旧库也只迁移一次 */
  private migrateSubmitSeq(): void {
    const columns = (this.db.prepare('PRAGMA table_info(task)').all() as { name: string }[]).map((column) => column.name)
    if (columns.includes('submit_seq')) return
    this.transaction(() => {
      const current = (this.db.prepare('PRAGMA table_info(task)').all() as { name: string }[]).map((column) => column.name)
      if (current.includes('submit_seq')) return
      this.db.exec('ALTER TABLE task ADD COLUMN submit_seq INTEGER')
      this.db.prepare('UPDATE task SET submit_seq = COALESCE((SELECT min(seq) FROM task_event WHERE task_id = task.id), rowid)').run()
    })
  }

  /* 写事务：同一进程内同步执行，其他进程的写入在此期间等待 */
  private transaction<T>(run: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const value = run()
      this.db.exec('COMMIT')
      return value
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private toTask(row: TaskRow): Task {
    return {
      id: row.id,
      ownerId: row.owner_id,
      requestId: row.request_id,
      skill: row.skill as Skill,
      requestText: row.request_text,
      inputHash: row.input_hash,
      submitSeq: Number(row.submit_seq),
      status: row.status,
      attemptId: row.attempt_id,
      runId: row.run_id,
      workerId: row.worker_id,
      revision: row.revision,
      cancelRequestedAt: row.cancel_requested_at,
      error: row.error,
      result: row.result ? (JSON.parse(row.result) as TaskResult) : null,
      createdAt: row.created_at,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      lastSeq: row.last_seq,
    }
  }

  private row(taskId: string): TaskRow | null {
    return (this.db.prepare('SELECT * FROM task WHERE id=?').get(taskId) as TaskRow | undefined) ?? null
  }

  /* 必须在事务内调用：写入事件并推进任务的游标 */
  private event(taskId: string, kind: string, payload: unknown): number {
    const info = this.db.prepare('INSERT INTO task_event (task_id, at, kind, payload) VALUES (?,?,?,?)').run(taskId, Date.now(), kind, JSON.stringify(payload ?? {}))
    const seq = Number(info.lastInsertRowid)
    this.db.prepare('UPDATE task SET last_seq=? WHERE id=?').run(seq, taskId)
    return seq
  }

  /* 幂等提交：同一所有者的同一 requestId 只对应一个任务，输入不同则冲突 */
  submit(input: SubmitInput): { task: Task; created: boolean } {
    const ownerId = typeof input.ownerId === 'string' ? input.ownerId.trim() : ''
    if (!ownerId || ownerId.length > 200) invalid('所有者标识无效')
    if (typeof input.requestId !== 'string' || !REQUEST_ID.test(input.requestId)) invalid('requestId 只能是 1–128 位字母、数字、点、下划线、冒号或连字符')
    const skill = input.skill
    if (!SKILLS.includes(skill)) invalid('不支持的技能')
    const requestText = typeof input.requestText === 'string' ? input.requestText.trim() : ''
    if (!requestText || requestText.length > MAX_REQUEST_TEXT) invalid(`任务内容不能为空，且不超过 ${MAX_REQUEST_TEXT} 字`)
    const inputHash = sha256(JSON.stringify([skill, requestText]))
    return this.transaction(() => {
      const existing = this.db.prepare('SELECT * FROM task WHERE owner_id=? AND request_id=?').get(ownerId, input.requestId) as TaskRow | undefined
      if (existing) {
        if (existing.input_hash !== inputHash) throw new QueueError('CONFLICT', '这个 requestId 已经用于不同的任务内容')
        return { task: this.toTask(existing), created: false }
      }
      if (this.isDraining()) throw new QueueError('UNAVAILABLE', '任务服务正等待在途任务完成，请稍后提交')
      const id = newId('task')
      this.db.prepare(`INSERT INTO task (id, owner_id, request_id, skill, request_text, input_hash, status, created_at) VALUES (?,?,?,?,?,?,'queued',?)`)
        .run(id, ownerId, input.requestId, skill, requestText, inputHash, Date.now())
      const submitSeq = this.event(id, 'task.submitted', { skill })
      this.db.prepare('UPDATE task SET submit_seq=? WHERE id=?').run(submitSeq, id)
      return { task: this.toTask(this.row(id)!), created: true }
    })
  }

  /* 所有入口都带 ownerId：别人的任务与不存在的任务同样返回空 */
  get(ownerId: string, taskId: string): Task | null {
    const row = this.db.prepare('SELECT * FROM task WHERE id=? AND owner_id=?').get(taskId, ownerId) as TaskRow | undefined
    return row ? this.toTask(row) : null
  }

  list(ownerId: string, limit = 50): Task[] {
    const size = Math.min(Math.max(Math.floor(limit) || 50, 1), 200)
    const rows = this.db.prepare('SELECT * FROM task WHERE owner_id=? ORDER BY submit_seq DESC, created_at DESC LIMIT ?').all(ownerId, size) as unknown as TaskRow[]
    return rows.map((row) => this.toTask(row))
  }

  isDraining(): boolean {
    return Boolean(this.db.prepare('SELECT id FROM dispatch_hold WHERE id=1').get())
  }

  setDraining(value: boolean): void {
    this.db.prepare(value ? 'INSERT OR IGNORE INTO dispatch_hold(id) VALUES(1)' : 'DELETE FROM dispatch_hold WHERE id=1').run()
  }

  hasQueued(): boolean {
    return Boolean(this.db.prepare("SELECT 1 FROM task WHERE status='queued' LIMIT 1").get())
  }

  /* 围栏：只有持有活动租约的 Worker 才能领取、写进度事件和提交终态。
     租约随进程退出才会易主，所以旧 Worker 的迟到写入在这里被拒绝。 */
  private holdsLease(workerId: string): boolean {
    const row = this.db.prepare('SELECT worker_id, heartbeat_at FROM worker_lease WHERE id=1').get() as { worker_id: string; heartbeat_at: number } | undefined
    return Boolean(row && row.worker_id === workerId && row.heartbeat_at > Date.now() - LEASE_STALE_MS)
  }

  /* 事务领取：全局与每人的名额在同一个写事务里核对，并发的领取只会串行通过。
     在 SQL 里直接挑出提交最早、且所有者名额未满的任务：按提交事件的单调 seq 排队，
     同一毫秒内的先后也是真实的提交顺序；某人排队再多也不会挡住别人。 */
  claimNext(options: ClaimOptions): Task | null {
    return this.transaction(() => {
      if (!this.holdsLease(options.workerId)) throw new QueueError('CONFLICT', '这个 Worker 没有活动租约，不能领取任务')
      if (this.isDraining()) return null
      const global = Number((this.db.prepare(`SELECT count(*) AS n FROM task WHERE status IN (${ACTIVE_STATUSES.map(() => '?').join(',')})`).get(...ACTIVE_STATUSES) as { n: number }).n)
      if (global >= options.globalSlots) return null
      const task = this.db.prepare(`
        SELECT t.* FROM task t
        WHERE t.status='queued'
          AND (SELECT count(*) FROM task a WHERE a.owner_id=t.owner_id AND a.status IN (${ACTIVE_STATUSES.map(() => '?').join(',')})) < ?
        ORDER BY t.submit_seq
        LIMIT 1
      `).get(...ACTIVE_STATUSES, options.userSlots) as TaskRow | undefined
      if (!task) return null
      const attemptId = randomBytes(12).toString('hex')
      const runId = newId('wx')
      this.db.prepare("UPDATE task SET status='running', attempt_id=?, run_id=?, worker_id=?, started_at=?, revision=revision+1 WHERE id=?")
        .run(attemptId, runId, options.workerId, Date.now(), task.id)
      this.event(task.id, 'task.claimed', { attemptId, runId })
      return this.toTask(this.row(task.id)!)
    })
  }

  /* 执行过程中的进度事件：只有持有租约的当前尝试能给仍在执行的任务追加，不改状态 */
  appendEvent(input: { taskId: string; attemptId: string; workerId: string; kind: string; payload: unknown }): number | null {
    return this.transaction(() => {
      const row = this.row(input.taskId)
      if (!row || !ACTIVE_STATUSES.includes(row.status) || row.attempt_id !== input.attemptId || row.worker_id !== input.workerId) return null
      if (!this.holdsLease(input.workerId)) return null
      return this.event(input.taskId, input.kind, input.payload)
    })
  }

  /* 取消：排队中的任务直接结束；执行中的任务记下取消请求，由 Worker 停止本次执行 */
  requestCancel(ownerId: string, taskId: string): Task | null {
    return this.transaction(() => {
      const row = this.db.prepare('SELECT * FROM task WHERE id=? AND owner_id=?').get(taskId, ownerId) as TaskRow | undefined
      if (!row) return null
      const now = Date.now()
      if (row.status === 'queued') {
        this.db.prepare("UPDATE task SET status='cancelled', cancel_requested_at=?, finished_at=?, revision=revision+1 WHERE id=?").run(now, now, row.id)
        this.event(row.id, 'task.cancelled', { stage: 'queued' })
      } else if (row.status === 'running') {
        this.db.prepare("UPDATE task SET status='cancel_requested', cancel_requested_at=?, revision=revision+1 WHERE id=?").run(now, row.id)
        this.event(row.id, 'task.cancel_requested', {})
      } else if (row.status !== 'cancel_requested') {
        throw new QueueError('CONFLICT', '任务已经结束，不能再取消')
      }
      return this.toTask(this.row(row.id)!)
    })
  }

  /* Worker 在执行期间轮询：只有本次尝试被要求取消时为真 */
  cancelRequested(taskId: string, attemptId: string): boolean {
    const row = this.row(taskId)
    return Boolean(row && row.attempt_id === attemptId && row.status === 'cancel_requested')
  }

  /* 终态只能由持有租约的当前尝试写入。取消一旦提出，晚到的成功或失败都记为已取消，结果不对外提供。
     返回空表示这次尝试已经不再拥有任务（例如被重启对账判定为中断，或租约已易主）。 */
  finish(input: FinishInput): Task | null {
    return this.transaction(() => {
      const row = this.row(input.taskId)
      if (!row || row.attempt_id !== input.attemptId || row.worker_id !== input.workerId || !ACTIVE_STATUSES.includes(row.status)) return null
      if (!this.holdsLease(input.workerId)) return null
      let status = input.status
      let result = input.result ?? null
      let error = input.error ?? null
      if (row.status === 'cancel_requested') {
        status = 'cancelled'
        result = null
        error = '任务已取消'
      }
      this.db.prepare('UPDATE task SET status=?, error=?, result=?, finished_at=?, revision=revision+1 WHERE id=?').run(status, error, result ? JSON.stringify(result) : null, Date.now(), row.id)
      this.event(row.id, `task.${status}`, error ? { error } : {})
      return this.toTask(this.row(row.id)!)
    })
  }

  /* 重启对账：接管租约的 Worker 在确认旧容器已回收后，把旧尝试记为中断，不自动重跑 */
  interrupt(taskId: string, attemptId: string, workerId: string, reason: string): Task | null {
    return this.transaction(() => {
      const row = this.row(taskId)
      if (!row || row.attempt_id !== attemptId || !ACTIVE_STATUSES.includes(row.status)) return null
      if (!this.holdsLease(workerId)) return null
      const cancelled = row.status === 'cancel_requested'
      const error = cancelled ? '任务已取消' : reason
      this.db.prepare('UPDATE task SET status=?, error=?, result=NULL, finished_at=?, revision=revision+1 WHERE id=?')
        .run(cancelled ? 'cancelled' : 'interrupted', error, Date.now(), row.id)
      this.event(row.id, cancelled ? 'task.cancelled' : 'task.interrupted', { error })
      return this.toTask(this.row(row.id)!)
    })
  }

  active(): Task[] {
    const rows = this.db.prepare(`SELECT * FROM task WHERE status IN (${ACTIVE_STATUSES.map(() => '?').join(',')}) ORDER BY created_at, id`).all(...ACTIVE_STATUSES) as unknown as TaskRow[]
    return rows.map((row) => this.toTask(row))
  }

  events(taskId: string, afterSeq = 0): TaskEvent[] {
    const rows = this.db.prepare('SELECT * FROM task_event WHERE task_id=? AND seq>? ORDER BY seq').all(taskId, Math.max(Math.floor(afterSeq) || 0, 0)) as unknown as EventRow[]
    return rows.map((row) => ({ seq: Number(row.seq), taskId: row.task_id, at: row.at, kind: row.kind, payload: JSON.parse(row.payload) }))
  }

  /* 一台机器同一时间只有一个 Worker 领取：租约记录进程号与心跳。
     只要旧进程还活着就不易主，心跳再旧也一样；旧进程确认退出后，新 Worker 才能接管并做重启对账。 */
  lease(): WorkerLease | null {
    const row = this.db.prepare('SELECT * FROM worker_lease WHERE id=1').get() as { worker_id: string; pid: number; started_at: number; heartbeat_at: number } | undefined
    return row ? { workerId: row.worker_id, pid: Number(row.pid), startedAt: row.started_at, heartbeatAt: row.heartbeat_at } : null
  }

  acquireLease(worker: { workerId: string; pid: number }): 'acquired' | 'busy' {
    return this.transaction(() => {
      const row = this.db.prepare('SELECT * FROM worker_lease WHERE id=1').get() as { worker_id: string; pid: number } | undefined
      if (row && row.worker_id !== worker.workerId && processAlive(Number(row.pid))) return 'busy'
      const now = Date.now()
      this.db.prepare('INSERT OR REPLACE INTO worker_lease (id, worker_id, pid, started_at, heartbeat_at) VALUES (1,?,?,?,?)').run(worker.workerId, worker.pid, now, now)
      return 'acquired'
    })
  }

  renewLease(workerId: string): boolean {
    return Number(this.db.prepare('UPDATE worker_lease SET heartbeat_at=? WHERE id=1 AND worker_id=?').run(Date.now(), workerId).changes) === 1
  }

  releaseLease(workerId: string): void {
    this.db.prepare('DELETE FROM worker_lease WHERE id=1 AND worker_id=?').run(workerId)
  }

  counts(): Record<string, number> {
    const counts: Record<string, number> = {}
    for (const row of this.db.prepare('SELECT status, count(*) AS n FROM task GROUP BY status').all() as { status: string; n: number }[]) counts[row.status] = Number(row.n)
    return counts
  }
}

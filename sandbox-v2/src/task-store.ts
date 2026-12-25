/* 单机任务库：SQLite 是任务、输入与事件游标的唯一权威。
   API 与 Worker 是两个进程，各自打开同一个库文件。提交、领取、取消和终态都在写事务里完成，
   事件随状态变更一起落库，所以 API 进程重启、浏览器断开都不影响任务本身。 */

import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, closeSync, mkdirSync, openSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { MAX_UPLOADS, MAX_BATCH_BYTES } from '../../web/shared/uploadPolicy.ts'
import { attachmentsOf, type Context, type Materials } from './materials.ts'
import type { CheckpointRef } from './checkpoint.ts'

/* 技能名只认小写字母、数字与连字符；是否已登记由任务 API 对照受信技能登记判断，任务库不认识具体技能 */
export const SKILL_ID = /^[a-z0-9][a-z0-9-]{1,62}$/
export type Skill = string
const MAX_INPUTS_BYTES = 1024 * 1024

export type TaskStatus =
  | 'queued'
  | 'running'
  /* 已请求暂停，等 Worker 在安全点收尾 */
  | 'pausing'
  /* 已在安全点停下并提交了检查点，不占名额 */
  | 'paused'
  | 'cancel_requested'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'interrupted'
/* 仍占用执行名额的状态 */
export const ACTIVE_STATUSES: readonly TaskStatus[] = ['running', 'pausing', 'cancel_requested']
export const TERMINAL_STATUSES: readonly TaskStatus[] = ['succeeded', 'failed', 'cancelled', 'interrupted']
/* 不占名额、但还没结束的状态 */
export const IDLE_STATUSES: readonly TaskStatus[] = ['queued', 'paused']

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
  skill?: string
  outcome: string
  phase: string
  errors: string[]
  image: { id: string; tag: string; piVersion: string }
  model: { provider: string; modelId: string; endpointSource: string; thinking: string; actionThinking: string }
  sandbox: { containerId: string; runtime: string; user: string; readonlyRootfs: boolean; networks: string[]; mounts: string[]; shmBytes: number } | null
  attestation: { uid: string; kernel: string; nodeVersion: string } | null
  turn: { settled: boolean; reason: string | null; finalText: string; toolCalls: number; failedToolCalls: number; toolsByName: Record<string, number> }
  gateway: { modelRequests: number; talentQueries: number; rejected: number; web?: number; knowledge?: number }
  delivery: { id: string; bytes: number; files: number; web: number; downloads: number } | null
  timingsMs: Record<string, number>
  /* 这次执行的 Pi 会话；续跑时与检查点里的同一个 */
  session: { sessionId: string } | null
  /* 这次执行是否从检查点续跑 */
  resumed: boolean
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
  /* 执行阶段与报告业务步骤，随进度事件更新 */
  phase: string | null
  step: string | null
  /* 最近提交的检查点，续跑从它开始 */
  checkpoint: CheckpointRef | null
  /* 技能声明的那个回合输入的 JSON 文本（没有声明时是平台的 task-input.json）。续跑原样沿用，所以 startedAt 不变，数据不会被判定过期而重新取数 */
  turnInput: string | null
  /* 首轮写进工作区的全部回合输入（文件名 → 内容）。公众号报告的早期任务只有 turnInput，续跑时由它补出这一份 */
  inputs: Record<string, string> | null
  pauseRequestedAt: number | null
  /* 续跑次数 */
  resumes: number
}

export interface TaskEvent {
  seq: number
  taskId: string
  at: number
  kind: string
  payload: unknown
}

export interface SubmitInput extends Materials {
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
  phase: string | null
  step: string | null
  checkpoint_ref: string | null
  turn_input: string | null
  inputs: string | null
  pause_requested_at: number | null
  resumes: number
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
  last_seq INTEGER NOT NULL DEFAULT 0,
  phase TEXT,
  step TEXT,
  checkpoint_ref TEXT,
  turn_input TEXT,
  inputs TEXT,
  pause_requested_at INTEGER,
  resumes INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS task_request ON task(owner_id, request_id);
CREATE INDEX IF NOT EXISTS task_queue ON task(status, created_at);
CREATE INDEX IF NOT EXISTS task_owner_status ON task(owner_id, status);
CREATE TABLE IF NOT EXISTS task_materials (
  task_id TEXT PRIMARY KEY REFERENCES task(id) ON DELETE CASCADE,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS task_event (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL REFERENCES task(id),
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS task_event_task ON task_event(task_id, seq);
CREATE TABLE IF NOT EXISTS task_publication (
  task_id TEXT NOT NULL REFERENCES task(id),
  web_index INTEGER NOT NULL,
  delivery_id TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  PRIMARY KEY (task_id, web_index)
);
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

/* 任务库里保存的检查点引用只有存储编号、摘要与归属，不含路径：任务库与快照目录一起搬到别处仍能续跑 */
function parseCheckpoint(text: string): CheckpointRef | null {
  try {
    const value = JSON.parse(text) as Partial<CheckpointRef>
    const hex = (field: unknown, length: number) => typeof field === 'string' && new RegExp(`^[0-9a-f]{${length}}$`).test(field)
    const text_ = (field: unknown) => typeof field === 'string' && field.length > 0 && field.length <= 200
    return hex(value.id, 32) && hex(value.digest, 64) && text_(value.ownerId) && text_(value.taskId) && text_(value.attemptId) && text_(value.image) ? (value as CheckpointRef) : null
  } catch {
    return null
  }
}

/* 保存下来的回合输入：不是合法对象时当作没有，续跑会退回到只用 turnInput 的那一份 */
function parseInputs(text: string | null): Record<string, string> | null {
  if (!text) return null
  try {
    const value = JSON.parse(text) as Record<string, unknown>
    if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length || !Object.values(value).every((item) => typeof item === 'string')) return null
    return value as Record<string, string>
  } catch {
    return null
  }
}

/* 可以续跑：已暂停；或中断、失败时手里仍有已提交的检查点。续跑永远是人触发的，不自动重试 */
const resumable = (row: TaskRow): boolean => row.status === 'paused' || ((row.status === 'interrupted' || row.status === 'failed') && parseCheckpoint(row.checkpoint_ref ?? '') !== null)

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
    store.migrate()
    return store
  }

  close(): void {
    this.db.close()
  }

  /* 旧库升级：任务表缺哪一列就补哪一列，已有的任务与事件原样保留。
     放进写事务，API 与 Worker 两个进程同时打开旧库也只迁移一次 */
  private migrate(): void {
    const additions: [string, string][] = [
      ['submit_seq', 'INTEGER'],
      ['phase', 'TEXT'],
      ['step', 'TEXT'],
      ['checkpoint_ref', 'TEXT'],
      ['turn_input', 'TEXT'],
      ['inputs', 'TEXT'],
      ['pause_requested_at', 'INTEGER'],
      ['resumes', 'INTEGER NOT NULL DEFAULT 0'],
    ]
    const present = () => (this.db.prepare('PRAGMA table_info(task)').all() as { name: string }[]).map((column) => column.name)
    if (additions.every(([name]) => present().includes(name))) return
    this.transaction(() => {
      const current = present()
      for (const [name, type] of additions) if (!current.includes(name)) this.db.exec(`ALTER TABLE task ADD COLUMN ${name} ${type}`)
      this.db.prepare('UPDATE task SET submit_seq = COALESCE(submit_seq, (SELECT min(seq) FROM task_event WHERE task_id = task.id), rowid)').run()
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
      phase: row.phase ?? null,
      step: row.step ?? null,
      checkpoint: row.checkpoint_ref ? parseCheckpoint(row.checkpoint_ref) : null,
      turnInput: row.turn_input ?? null,
      inputs: parseInputs(row.inputs),
      pauseRequestedAt: row.pause_requested_at,
      resumes: Number(row.resumes ?? 0),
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
    if (typeof skill !== 'string' || !SKILL_ID.test(skill) || skill.includes('--')) invalid('技能名无效')
    const requestText = typeof input.requestText === 'string' ? input.requestText.trim() : ''
    if (!requestText || requestText.length > MAX_REQUEST_TEXT) invalid(`任务内容不能为空，且不超过 ${MAX_REQUEST_TEXT} 字`)
    const attachments = attachmentsOf(input.attachments)
    const { previousTaskId, model, chatHistoryIds, skills } = input
    if (skills !== undefined && (!/^chat:[a-f0-9]{64}$/.test(ownerId) || !Array.isArray(skills) ||
      skills.length < 2 || skills.length > 16 || skills[0] !== skill || new Set(skills).size !== skills.length ||
      skills.some(id => typeof id !== 'string' || !SKILL_ID.test(id) || id === 'general'))) invalid('智能体组合无效')
    if (chatHistoryIds !== undefined && (!/^chat:[a-f0-9]{64}$/.test(ownerId) || previousTaskId !== undefined ||
        !Array.isArray(chatHistoryIds) || chatHistoryIds.length > 16 || new Set(chatHistoryIds).size !== chatHistoryIds.length ||
        chatHistoryIds.some(id => typeof id !== 'string' || !/^task-[a-z0-9-]+$/.test(id)))) invalid('对话历史编号无效')
    if (previousTaskId !== undefined && (typeof previousTaskId !== 'string' || !/^task-[a-z0-9-]+$/.test(previousTaskId))) invalid('上轮任务编号无效')
    if (model !== undefined && !['youcai','deepseek-flash','deepseek-v4-pro'].includes(model)) invalid('未登记的模型')
    const material = attachments.length || previousTaskId || model || chatHistoryIds || skills ? JSON.stringify({attachments,previousTaskId,model,chatHistoryIds,skills}) : ''
    const inputHash = sha256(JSON.stringify([skill, requestText]) + material)
    return this.transaction(() => {
      const existing = this.db.prepare('SELECT * FROM task WHERE owner_id=? AND request_id=?').get(ownerId, input.requestId) as TaskRow | undefined
      if (existing) {
        if (existing.input_hash !== inputHash) throw new QueueError('CONFLICT', '这个 requestId 已经用于不同的任务内容')
        return { task: this.toTask(existing), created: false }
      }
      if (this.isDraining()) throw new QueueError('UNAVAILABLE', '任务服务正等待在途任务完成，请稍后提交')
      for (const id of chatHistoryIds ?? []) {
        const previous = this.get(ownerId, id)
        if (!previous?.runId || previous.status !== 'succeeded') throw new QueueError('NOT_FOUND','无可用的历史对话')
      }
      if (previousTaskId) {
        const previous = this.get(ownerId,previousTaskId)
        if (!previous || previous.skill !== skill || previous.status !== 'succeeded') throw new QueueError('NOT_FOUND','无可用的上轮任务')
      }
      if (Number(this.db.prepare("SELECT count(*) n FROM task WHERE status='queued' AND owner_id=?").get(ownerId)?.n) >= 512 ||
          Number(this.db.prepare("SELECT count(*) n FROM task WHERE status='queued'").get()?.n) >= 2048) {
        throw new QueueError('UNAVAILABLE','队列已满，请稍后重试')
      }
      const id = newId('task')
      this.db.prepare(`INSERT INTO task (id, owner_id, request_id, skill, request_text, input_hash, status, created_at) VALUES (?,?,?,?,?,?,'queued',?)`)
        .run(id, ownerId, input.requestId, skill, requestText, inputHash, Date.now())
      if (material) this.db.prepare('INSERT INTO task_materials VALUES (?,?)').run(id,material)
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

  /** Only the immutable files submitted with this task. No inherited inputs or outputs. */
  submittedAttachments(ownerId: string, taskId: string) {
    const row = this.db.prepare(`SELECT m.data FROM task_materials m JOIN task t ON m.task_id=t.id
      WHERE t.owner_id=? AND t.id=?`).get(ownerId, taskId)
    return row ? (JSON.parse(String(row.data)) as Materials).attachments ?? [] : []
  }

  context(ownerId:string, taskId:string): Context {
    const current = this.get(ownerId,taskId)
    if (!current) throw new QueueError('NOT_FOUND','任务不存在')
    const read = (id:string): Materials => JSON.parse(String(this.db.prepare('SELECT data FROM task_materials WHERE task_id=?').get(id)?.data ?? '{}'))
    const input = read(taskId)
    const history:Context['history'] = []
    const attachments = [...(input.attachments ?? [])]
    let size = attachments.reduce((n,f)=>n+Buffer.byteLength(f.dataBase64,'base64'),0)
    // Web chat supplies an ordered, bounded list. The public task API keeps
    // its existing single-skill parent chain. Newer uploads take precedence.
    const chat = input.chatHistoryIds?.slice()
    let parent = chat ? chat.pop() : input.previousTaskId
    while (parent && history.length < 16) {
      const task = this.get(ownerId,parent)
      if (!task?.runId || task.status !== 'succeeded' || (!chat && task.skill !== current.skill))
        throw new QueueError('NOT_FOUND','无可用的上轮任务')
      history.unshift({message:task.requestText,answer:task.result?.turn.finalText ?? '',runId:task.runId,
        ...(chat ? { skill:task.skill } : {})})
      const data = read(parent)
      for (const file of data.attachments ?? []) {
        if (attachments.length >= MAX_UPLOADS || size + Buffer.byteLength(file.dataBase64,'base64') > MAX_BATCH_BYTES || attachments.some(a=>a.name===file.name)) continue
        attachments.push(file)
        size += Buffer.byteLength(file.dataBase64,'base64')
      }
      parent = chat ? chat.pop() : data.previousTaskId
    }
    return {...input,history,attachments}
  }

  readiness() {
    const lease = this.lease()
    const ageMs = lease ? Date.now() - lease.heartbeatAt : null
    const ready = ageMs !== null && ageMs >= 0 && ageMs < LEASE_STALE_MS && !this.isDraining()
    return { ready, ageMs, staleAfterMs:LEASE_STALE_MS }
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
      const runId = newId('run')
      this.db.prepare("UPDATE task SET status='running', attempt_id=?, run_id=?, worker_id=?, started_at=?, revision=revision+1 WHERE id=?")
        .run(attemptId, runId, options.workerId, Date.now(), task.id)
      this.event(task.id, 'task.claimed', { attemptId, runId, resumed: parseCheckpoint(task.checkpoint_ref ?? '') !== null })
      return this.toTask(this.row(task.id)!)
    })
  }

  /* 执行过程中的进度事件：只有持有租约的当前尝试能给仍在执行的任务追加，不改状态 */
  appendEvent(input: { taskId: string; attemptId: string; workerId: string; kind: string; payload: unknown }): number | null {
    return this.transaction(() => {
      const row = this.row(input.taskId)
      if (!row || !ACTIVE_STATUSES.includes(row.status) || row.attempt_id !== input.attemptId || row.worker_id !== input.workerId) return null
      if (!this.holdsLease(input.workerId)) return null
      const seq = this.event(input.taskId, input.kind, input.payload)
      /* 阶段与业务步骤随事件持久化：暂停、重启之后界面仍能说出停在哪里 */
      const payload = (input.payload ?? null) as { phase?: unknown; status?: unknown } | null
      if (input.kind === 'task.phase' && typeof payload?.phase === 'string') this.db.prepare('UPDATE task SET phase=? WHERE id=?').run(payload.phase.slice(0, 64), input.taskId)
      if (input.kind === 'task.tool' && typeof payload?.status === 'string') this.db.prepare('UPDATE task SET step=? WHERE id=?').run(payload.status.slice(0, 64), input.taskId)
      return seq
    })
  }

  /* 取消：排队中的任务直接结束；执行中的任务记下取消请求，由 Worker 停止本次执行 */
  requestCancel(ownerId: string, taskId: string): Task | null {
    return this.transaction(() => {
      const row = this.db.prepare('SELECT * FROM task WHERE id=? AND owner_id=?').get(taskId, ownerId) as TaskRow | undefined
      if (!row) return null
      const now = Date.now()
      if (row.status === 'queued' || resumable(row)) {
        this.db.prepare("UPDATE task SET status='cancelled', cancel_requested_at=?, finished_at=?, revision=revision+1 WHERE id=?").run(now, now, row.id)
        this.event(row.id, 'task.cancelled', { stage: row.status })
      } else if (row.status === 'running' || row.status === 'pausing') {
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

  /* 暂停：排队中的任务立即暂停、不占名额；执行中的任务记下请求，由 Worker 在安全点收尾并保存检查点 */
  requestPause(ownerId: string, taskId: string): Task | null {
    return this.transaction(() => {
      const row = this.db.prepare('SELECT * FROM task WHERE id=? AND owner_id=?').get(taskId, ownerId) as TaskRow | undefined
      if (!row) return null
      if (row.status === 'queued') {
        this.db.prepare("UPDATE task SET status='paused', pause_requested_at=?, revision=revision+1 WHERE id=?").run(Date.now(), row.id)
        this.event(row.id, 'task.paused', { stage: 'queued' })
      } else if (row.status === 'running') {
        this.db.prepare("UPDATE task SET status='pausing', pause_requested_at=?, revision=revision+1 WHERE id=?").run(Date.now(), row.id)
        this.event(row.id, 'task.pause_requested', {})
      } else if (row.status !== 'pausing' && row.status !== 'paused') {
        throw new QueueError('CONFLICT', '任务已经结束，不能再暂停')
      }
      return this.toTask(this.row(row.id)!)
    })
  }

  /* Worker 在执行期间轮询：只有本次尝试被要求暂停时为真 */
  pauseRequested(taskId: string, attemptId: string): boolean {
    const row = this.row(taskId)
    return Boolean(row && row.attempt_id === attemptId && row.status === 'pausing')
  }

  /* 续跑：已暂停的任务，或中断时手里仍有已提交检查点的任务，重新排队。
     重复调用不会多建尝试：已在队列或执行中的任务原样返回。第一个检查点之前中断的任务不能续跑。 */
  resume(ownerId: string, taskId: string): Task | null {
    return this.transaction(() => {
      const row = this.db.prepare('SELECT * FROM task WHERE id=? AND owner_id=?').get(taskId, ownerId) as TaskRow | undefined
      if (!row) return null
      if (resumable(row)) {
        this.db.prepare("UPDATE task SET status='queued', resumes=resumes+1, error=NULL, finished_at=NULL, revision=revision+1 WHERE id=?").run(row.id)
        this.event(row.id, 'task.resumed', { resumes: Number(row.resumes ?? 0) + 1 })
      } else if (row.status !== 'queued' && row.status !== 'running' && row.status !== 'pausing') {
        throw new QueueError('CONFLICT', row.status === 'interrupted' || row.status === 'failed' ? '任务在第一个检查点之前中断，不能续跑，请重新提交' : '任务已经结束，不能续跑')
      }
      return this.toTask(this.row(row.id)!)
    })
  }

  /* Worker 在安全点保存了检查点、并确认沙箱已回收之后调用：把等待暂停的任务记为已暂停。
     只有持有租约的当前尝试、任务确实在等暂停、检查点属于这个任务与这次尝试时才成立；
     其余情况返回空，调用方要回收刚写出的快照。返回被替代的旧检查点，由调用方回收。 */
  commitPause(input: { taskId: string; attemptId: string; workerId: string; checkpoint: CheckpointRef; turnInput: string; inputs?: Record<string, string> }): { task: Task; previous: CheckpointRef | null } | null {
    return this.transaction(() => {
      const row = this.row(input.taskId)
      const checkpoint = input.checkpoint
      if (!row || row.attempt_id !== input.attemptId || row.worker_id !== input.workerId || row.status !== 'pausing') return null
      if (checkpoint.taskId !== row.id || checkpoint.ownerId !== row.owner_id || checkpoint.attemptId !== row.attempt_id) return null
      if (typeof input.turnInput !== 'string' || !input.turnInput || input.turnInput.length > 65536) return null
      /* 带了完整输入时一并保存；文件名与体积按执行器的约定核对，存不下的快照不登记 */
      let inputs: string | null = null
      if (input.inputs) {
        const names = Object.keys(input.inputs)
        if (!names.length || names.length > 16 || names.some((name) => !/^[a-z0-9][a-z0-9-]{0,48}\.json$/.test(name))) return null
        inputs = JSON.stringify(input.inputs)
        if (inputs.length > MAX_INPUTS_BYTES) return null
      }
      if (!this.holdsLease(input.workerId)) return null
      const previous = row.checkpoint_ref ? parseCheckpoint(row.checkpoint_ref) : null
      this.db.prepare("UPDATE task SET status='paused', checkpoint_ref=?, turn_input=?, inputs=?, phase='paused', finished_at=NULL, revision=revision+1 WHERE id=?")
        .run(JSON.stringify(checkpoint), input.turnInput, inputs, row.id)
      this.event(row.id, 'task.paused', { stage: 'safe-point', checkpoint: checkpoint.id })
      return { task: this.toTask(this.row(row.id)!), previous }
    })
  }

  /* 任务不再可续跑时清掉检查点引用；快照文件由调用方删除。仍有检查点的中断任务保留引用 */
  clearCheckpoint(taskId: string, checkpointId: string): boolean {
    return this.transaction(() => {
      const row = this.row(taskId)
      if (!row || resumable(row) || row.status === 'running' || row.status === 'pausing' || row.status === 'cancel_requested' || row.status === 'queued') return false
      const current = row.checkpoint_ref ? parseCheckpoint(row.checkpoint_ref) : null
      if (!current || current.id !== checkpointId) return false
      this.db.prepare('UPDATE task SET checkpoint_ref=NULL WHERE id=?').run(row.id)
      return true
    })
  }

  /* 取消或成功落库后进程可能在清理前退出。启动对账时补齐不可续跑任务的引用清理。 */
  releaseTerminalCheckpoints(): void {
    this.db.prepare("UPDATE task SET checkpoint_ref=NULL WHERE status IN ('cancelled','succeeded') AND checkpoint_ref IS NOT NULL").run()
  }

  /* 所有仍被任务引用的检查点编号：清扫孤儿快照时用 */
  checkpointIds(): string[] {
    const rows = this.db.prepare('SELECT checkpoint_ref FROM task WHERE checkpoint_ref IS NOT NULL').all() as { checkpoint_ref: string }[]
    return rows.flatMap((row) => {
      const checkpoint = parseCheckpoint(row.checkpoint_ref)
      return checkpoint ? [checkpoint.id] : []
    })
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

  /** Pin a share link to one immutable webpage. Repeated owner requests return the same link. */
  publicationForOwner(ownerId: string, taskId: string, index: number, action: 'read' | 'publish' | 'revoke'): string | null {
    return this.transaction(() => {
      const task = this.get(ownerId, taskId)
      const delivery = task?.result?.delivery
      if (task?.status !== 'succeeded' || !delivery || !Number.isSafeInteger(index) || index < 0 || index >= delivery.web) return null
      if (action === 'revoke') {
        this.db.prepare('DELETE FROM task_publication WHERE task_id=? AND web_index=?').run(taskId, index)
        return null
      }
      if (action === 'publish') {
        this.db.prepare(`INSERT INTO task_publication (task_id,web_index,delivery_id,token) VALUES (?,?,?,?)
          ON CONFLICT(task_id,web_index) DO UPDATE SET delivery_id=excluded.delivery_id,token=excluded.token
          WHERE task_publication.delivery_id<>excluded.delivery_id`).run(taskId, index, delivery.id, randomBytes(24).toString('hex'))
      }
      const row = this.db.prepare('SELECT token FROM task_publication WHERE task_id=? AND web_index=? AND delivery_id=?').get(taskId, index, delivery.id)
      return row ? String(row.token) : null
    })
  }

  publishedPage(token: string): { delivery_id: string; web_index: number } | undefined {
    return this.db.prepare('SELECT delivery_id,web_index FROM task_publication WHERE token=?').get(token) as { delivery_id: string; web_index: number } | undefined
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

import {createHash,randomUUID} from 'node:crypto'
import {chmodSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import type {IncomingMessage,ServerResponse} from 'node:http'
import {parseCourseGraphInput} from './courseGraphResult.ts'
type CourseInput = ReturnType<typeof parseCourseGraphInput>
export const courseGraphTaskPath = '/v1/course-association-graph-generation/tasks'
const taskPath = courseGraphTaskPath
const hash = (value:string)=>createHash('sha256').update(value).digest('hex')
type Send = (res: ServerResponse, status: number, body: unknown) => void
type Row = { id: string; client: string; status: string; input: string; created: string; updated: string;
  result: string | null; lookup: string | null; error: string | null }

export function createCourseGraphTasks(
  dbFile: string, run: (input: any, id: string, client: string) => Promise<{ result: unknown; lookup: unknown }>,
  resolveOverview: (input: CourseInput, client: string) => unknown,
  readBody: (req: IncomingMessage, limit: number) => Promise<Buffer>, send: Send,
) {
  const clients = new Map<string, string>()
  const config = JSON.parse(process.env.COURSE_BUILDING_API_KEYS || process.env.TARGET_POSITION_API_KEYS || '{}')
  for (const [client, token] of Object.entries(config)) {
    if (typeof token !== 'string' || token.length < 24 || /\s/.test(token) || clients.has(hash(token))) {
      throw Error('COURSE_BUILDING_API_KEYS 配置无效')
    }
    clients.set(hash(token), client)
  }
  const db = clients.size ? new DatabaseSync(dbFile) : undefined
  if(db) chmodSync(dbFile,0o600)
  db?.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY, client TEXT NOT NULL, idem TEXT, status TEXT NOT NULL,
      input TEXT NOT NULL, result TEXT, lookup TEXT, error TEXT,
      created TEXT NOT NULL, updated TEXT NOT NULL, UNIQUE(client, idem)
    );
    UPDATE tasks SET status='failed', error='INTERRUPTED', updated=datetime('now') WHERE status='running';
  `)
  let busy = false
  function drain() {
    if (busy || !db) return
    const row = db.prepare("SELECT * FROM tasks WHERE status='queued' ORDER BY rowid LIMIT 1").get() as Row | undefined
    if (!row) return
    db.prepare("UPDATE tasks SET status='running', updated=? WHERE id=?").run(new Date().toISOString(), row.id)
    busy = true
    void Promise.resolve().then(() => run(JSON.parse(row.input), row.id, row.client)).then(({ result, lookup }) => {
      db.prepare("UPDATE tasks SET status='succeeded', result=?, lookup=?, updated=? WHERE id=?")
        .run(JSON.stringify(result), JSON.stringify(lookup), new Date().toISOString(), row.id)
    }).catch(error => {
      db.prepare("UPDATE tasks SET status='failed', error=?, updated=? WHERE id=?")
        .run(error instanceof Error && ['PROFESSION_ID_NAME_MISMATCH','PROFESSION_INDUSTRY_NOT_FOUND','PROFESSION_ROLES_NOT_FOUND','INDUSTRY_SCOPE_TOO_BROAD','PROFESSION_ROLES_TOO_BROAD','NO_COURSE_EVIDENCE','COURSE_EVIDENCE_FAILED','MODEL_GENERATION_FAILED','INVALID_GENERATED_CONTENT','GRAPH_INDUSTRY_SCOPE_UNSUPPORTED','GRAPH_SINGLE_BAND_SOURCE','COURSE_PACKAGE_COVERAGE_UNSUPPORTED','COURSE_WITHOUT_ABILITY_EVIDENCE'].includes(error.message) ? error.message : 'GENERATION_FAILED', new Date().toISOString(), row.id)
    }).finally(() => {
      busy = false
      setImmediate(drain)
    })
  }
  setImmediate(drain)
  return async (req: IncomingMessage, res: ServerResponse, path: string, adminClient?: string) => {
    res.setHeader('Cache-Control', 'no-store')
    if (!db) return send(res, 503, { error: 'SERVICE_DISABLED' })
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization || '')?.[1]
    const client = adminClient ?? (token && clients.get(hash(token)))
    if (!client) return send(res, 401, { error: 'UNAUTHORIZED' })
    const view = (r: Row) => ({
      taskId: r.id, status: r.status, createdAt: r.created, updatedAt: r.updated, simulated: true,
      ...(r.lookup ? { lookup: JSON.parse(r.lookup) } : {}),
      ...(r.error ? { error: r.error } : {}),
    })
    if (req.method === 'POST' && path === taskPath) {
      const idem = req.headers['idempotency-key']
      if (idem !== undefined && (typeof idem !== 'string' || !/^[!-~]{1,128}$/.test(idem))) {
        return send(res, 400, { error: 'INVALID_IDEMPOTENCY_KEY' })
      }
      let input: CourseInput
      try { input = parseCourseGraphInput(JSON.parse((await readBody(req, 32_768)).toString('utf8'))) }
      catch { return send(res, 400, { error: 'INVALID_INPUT' }) }
      const body = JSON.stringify(input)
      if (idem) {
        const old = db.prepare('SELECT * FROM tasks WHERE client=? AND idem=?').get(client, idem) as Row | undefined
        if (old) return JSON.stringify((({overviewSnapshot,...request})=>request)(JSON.parse(old.input))) === body ? send(res, 202, view(old)) : send(res, 409, { error: 'IDEMPOTENCY_CONFLICT' })
      }
      const pending = Number(db.prepare("SELECT count(*) AS n FROM tasks WHERE status IN ('queued', 'running')").get()?.n)
      if (pending >= 20) return send(res, 429, { error: 'QUEUE_FULL' })
      let overviewSnapshot: unknown
      try { overviewSnapshot=resolveOverview(input,client) } catch(error) { return send(res,409,{error:error instanceof Error ? error.message : 'OVERVIEW_REQUIRED'}) }
      const id = randomUUID()
      const now = new Date().toISOString()
      db.prepare("INSERT INTO tasks (id, client, idem, status, input, created, updated) VALUES (?,?,?,'queued',?,?,?)")
        .run(id, client, idem ?? null, JSON.stringify({...input,overviewSnapshot}), now, now)
      res.setHeader('Location', taskPath + '/' + id)
      send(res, 202, { taskId: id, status: 'queued', simulated: true, createdAt: now })
      setImmediate(drain)
      return
    }
    const segments = path.slice(taskPath.length + 1).split('/')
    if (req.method !== 'GET' || !/^[0-9a-f-]{36}$/.test(segments[0]) ||
      !(segments.length === 1 || segments.length === 2 && segments[1] === 'result')) {
      return send(res, 404, { error: 'NOT_FOUND' })
    }
    const row = db.prepare('SELECT * FROM tasks WHERE id=? AND client=?').get(segments[0], client) as Row | undefined
    if (!row) return send(res, 404, { error: 'NOT_FOUND' })
    if (segments.length === 1) return send(res, 200, view(row))
    if (row.status !== 'succeeded') return send(res, 409, view(row))
    res.setHeader('X-Data-Mode', 'simulation')
    return send(res, 200, JSON.parse(row.result!))
  }
}

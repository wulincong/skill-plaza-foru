import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { query } from '../../../scripts/talent-data/service.mjs'
import { lookupCatalog } from '../../../scripts/talent-data/position-catalog.mjs'
import type { PiRunner } from './piRunner.ts'
import { draftInstructions, formatPosition, parseDraft } from './targetPositionResult.ts'

export const taskPath = '/v1/target-position-generation/tasks'
const skillPrompt = new URL('../../../.agents/skills/target-position-generation/SKILL.md', import.meta.url)
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const stamp = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium',
}).format(new Date())

class TaskError extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

function parseInput(value: any) {
  const field = (key: string, max: number, required = false) => {
    const v = value?.[key] ?? ''
    if (typeof v !== 'string' || v.length > max || (required && !v.trim())) throw Error(key)
    return v.trim()
  }
  const professionId = value?.professionId
  if (!(Number.isSafeInteger(professionId) && professionId > 0) && !(typeof professionId === 'string' && /^[1-9]\d{0,39}$/.test(professionId))) throw Error('professionId')
  const quantity = value.requQuantity ?? ''
  if (quantity !== '' && !(Number.isSafeInteger(quantity) && quantity >= 0 && quantity <= 100_000_000)) throw Error('requQuantity')
  return {
    professionId, majorName: field('majorName', 80, true), positionName: field('positionName', 60, true),
    targetPositionId: field('targetPositionId', 128, true), requQuantity: quantity, salaryRange: field('salaryRange', 80),
    professionMatch: field('professionMatch', 1000), skillRequ: field('skillRequ', 2000),
    tagContent: field('tagContent', 120), tagType: field('tagType', 60),
  }
}
type Input = ReturnType<typeof parseInput>

export async function lookupEvidence(input: Input, workspace: string) {
  const catalog = await lookupCatalog({ job: input.positionName, match: 'exact' })
  const textile = input.majorName.includes('纺织') ? (await lookupCatalog({ industry: '纺织', match: 'exact' })).industries[0] : undefined
  const matches = catalog.industries
  const chain = textile ?? (matches.length === 1 ? matches[0] : undefined)
  const roleNames = [input.positionName]
  if (textile && input.positionName === '设备维护与管理') {
    roleNames.push('设备维护', '设备维修', '设备保全', '设备运维')
  }
  const result = await query({
    schema: 'talent-query/1', sourceId: 'talent-main',
    cohorts: [{ id: 'target', filters: {
      region: { level: 'national' }, title: { any: roleNames },
      ...(chain ? { industries: [{ id: chain.id }] } : {}),
    } }],
    metrics: ['positions.count', 'companies.count', 'salary.summary', 'education.distribution', 'experience.distribution', 'title.top'],
    output: { topN: 10 },
    execution: { freshness: 'cache-ok', deadlineMs: 240_000 },
  }, { workspace }).catch(() => { throw new TaskError('TALENT_QUERY_FAILED') })
  if (!['complete', 'empty'].includes(result.status)) throw new TaskError('TALENT_QUERY_FAILED')
  return {
    chain: { id: chain?.id ?? null, name: chain?.name ?? '待匹配产业链' },
    // Root-level catalog results do not establish a more specific business node.
    node: '待匹配产业节点',
    roleNames, status: result.status, sampleCount: result.cohorts[0].positions,
    metrics: result.metrics, dataReadAt: result.freshness.dataReadAt, contentHash: result.contentHash,
  }
}

export function simulatedMetrics(input: Input, evidence: Awaited<ReturnType<typeof lookupEvidence>>) {
  const seed = Buffer.from(hash(input.targetPositionId + ':' + input.positionName), 'hex')
  const sampleN = Number(evidence.sampleCount) || 0
  const companyN = Number(evidence.metrics.find((m: any) => m.name === 'companies.count')?.value) || 0
  const annual = Number(input.requQuantity === '' ? (sampleN ? Math.min(100_000_000, sampleN * 4) : 120 + seed[0] * 3) : input.requQuantity)
  // A point-in-time company share usually overstates the annual unique share.
  const ratio = sampleN && companyN ? 0.18 + 0.38 * Math.min(1, companyN / sampleN) : 0.22 + seed[1] / 1000
  const companies = Math.min(annual, Math.max(annual ? 1 : 0, Math.round(annual * ratio)))
  const weights = [84, 62, 121, 110, 101, 96, 92, 101, 116, 112, 102, 89]
    .map((w, i) => w + (seed[i + 4] % 19) - 9)
  const sum = weights.reduce((a, b) => a + b)
  let allocated = 0
  let cumulative = 0
  const months = weights.map(weight => {
    cumulative += weight
    const bound = Math.round(annual * cumulative / sum)
    const count = bound - allocated
    allocated = bound
    return count
  })
  const salaryMetric = evidence.metrics.find((m: any) => m.name === 'salary.summary')
  const band = salaryMetric?.value
  const min = Number(band?.p25)
  const max = Number(band?.p75)
  const salary = input.salaryRange || (min > 0 && max >= min ? `${min}K-${max}K` : '待核实')
  return {
    annual, companies, months, salary, demandLevel: annual >= 4000 ? '高' : annual >= 600 ? '中' : '低',
    coverage: (66 + seed[2] % 280 / 10).toFixed(1), yoy: annual ? ((seed[3] % 240 - 80) / 10).toFixed(1) : '0',
  }
}

type SessionOptions = NonNullable<Parameters<PiRunner['createSession']>[1]>
export async function generatePosition(input: Input, workspace: string, runner: PiRunner, options: SessionOptions) {
  const evidence = await lookupEvidence(input, workspace)
  const metrics = simulatedMetrics(input, evidence)
  const prompt = readFileSync(skillPrompt, 'utf8') + draftInstructions + '\n' + JSON.stringify({
    input, evidence, simulatedMetrics: metrics,
  })
  let previousError = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    let response: string
    let session: string | undefined
    try {
      session = await runner.createSession(join(workspace, 'attempt-' + attempt), { ...options, disableTools: true })
      const sid = session
      response = await new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => finish(() => reject(Error('timeout'))), 240_000)
        const stop = runner.listen(sid, event => {
          if (event.kind === 'error') finish(() => reject(Error(event.message)))
          if (event.kind === 'terminal') finish(() => resolve(event.response))
        })
        function finish(callback: () => void) {
          clearTimeout(timer)
          stop()
          callback()
        }
        void runner.send(sid, prompt + previousError).catch(error => finish(() => reject(error)))
      })
    } catch {
      throw new TaskError('MODEL_GENERATION_FAILED')
    } finally {
      if (session) runner.disposeSession(session)
    }
    try {
      const draft = parseDraft(response)
      return {
        result: {
          industryChain: evidence.chain, profession: { id: input.professionId, name: input.majorName },
          positions: [formatPosition(input, evidence.chain, evidence.node, draft, metrics, stamp())],
        },
        lookup: { roleNames: evidence.roleNames, status: evidence.status, sampleCount: evidence.sampleCount,
          dataReadAt: evidence.dataReadAt, contentHash: evidence.contentHash },
      }
    } catch (error) {
      previousError = '\n上一版未通过结构校验。请重新生成全部内容。' +
        (error instanceof SyntaxError ? '输出有效 JSON。' : String((error as Error).message).slice(0, 150))
    }
  }
  throw new TaskError('INVALID_GENERATED_CONTENT')
}

type Send = (res: ServerResponse, status: number, body: unknown) => void
type Row = { id: string; client: string; status: string; input: string; created: string; updated: string;
  result: string | null; lookup: string | null; error: string | null }

export function createTargetPositionTasks(
  dbFile: string, run: (input: Input, id: string) => Promise<{ result: unknown; lookup: unknown }>,
  readBody: (req: IncomingMessage, limit: number) => Promise<Buffer>, send: Send,
) {
  const clients = new Map<string, string>()
  const config = JSON.parse(process.env.TARGET_POSITION_API_KEYS || '{}')
  for (const [client, token] of Object.entries(config)) {
    if (typeof token !== 'string' || token.length < 24 || /\s/.test(token) || clients.has(hash(token))) {
      throw Error('TARGET_POSITION_API_KEYS 配置无效')
    }
    clients.set(hash(token), client)
  }
  const db = clients.size ? new DatabaseSync(dbFile) : undefined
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
    void Promise.resolve().then(() => run(JSON.parse(row.input), row.id)).then(({ result, lookup }) => {
      db.prepare("UPDATE tasks SET status='succeeded', result=?, lookup=?, updated=? WHERE id=?")
        .run(JSON.stringify(result), JSON.stringify(lookup), new Date().toISOString(), row.id)
    }).catch(error => {
      db.prepare("UPDATE tasks SET status='failed', error=?, updated=? WHERE id=?")
        .run(error instanceof TaskError ? error.code : 'GENERATION_FAILED', new Date().toISOString(), row.id)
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
      let input: Input
      try { input = parseInput(JSON.parse((await readBody(req, 16_384)).toString('utf8'))) }
      catch { return send(res, 400, { error: 'INVALID_INPUT' }) }
      const body = JSON.stringify(input)
      if (idem) {
        const old = db.prepare('SELECT * FROM tasks WHERE client=? AND idem=?').get(client, idem) as Row | undefined
        if (old) return old.input === body ? send(res, 202, view(old)) : send(res, 409, { error: 'IDEMPOTENCY_CONFLICT' })
      }
      const pending = Number(db.prepare("SELECT count(*) AS n FROM tasks WHERE status IN ('queued', 'running')").get()?.n)
      if (pending >= 20) return send(res, 429, { error: 'QUEUE_FULL' })
      const id = randomUUID()
      const now = new Date().toISOString()
      db.prepare("INSERT INTO tasks (id, client, idem, status, input, created, updated) VALUES (?,?,?,'queued',?,?,?)")
        .run(id, client, idem ?? null, body, now, now)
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

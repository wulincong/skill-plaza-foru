#!/usr/bin/env node
/* 第 3 步的可复验入口：在临时状态目录里启动真实的任务 API 与常驻 Worker，
   用测试身份 A、B 验证并发名额、排队、幂等提交、所有者隔离、API 重启与事件重连、取消和 Worker 重启对账。
     npm --prefix sandbox-v2 run queue:acceptance
   每次执行都新建一个 0700 的临时目录，任务库、运行记录与私有成品都在里面，结束后保留并打印位置。
   任务由已授权模型在 runsc 沙箱内真实执行，会实际读取岗位数据。 */

import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { closeSync, openSync } from 'node:fs'
import { chmod, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { createServer, request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { loadImageLock, SandboxWorker } from '../src/sandbox.ts'
import { API_PREFIX } from '../src/task-api.ts'
import { WECHAT_IMAGE_LOCK_FILE } from '../src/wechat.ts'

interface Check {
  name: string
  ok: boolean
  detail: string
}

interface TaskView {
  id: string
  status: string
  attemptId: string | null
  runId: string | null
  error: string | null
  result: { turn: { toolCalls: number }; delivery: { webPath: string; downloadPaths: string[] } | null } | null
}

interface StreamEvent {
  id: number
  event: string
  at: number
}

interface Process {
  pid: number
  exit: Promise<{ code: number | null; signal: string | null }>
}

const REQUEST = '广东省人工智能产业人才需求，供高职院校专业负责人阅读'
const SANDBOX_DIR = fileURLToPath(new URL('..', import.meta.url))
const TERMINAL = new Set(['succeeded', 'failed', 'cancelled', 'interrupted'])
/* 单个任务从领取到结束的最长等待 */
const TASK_WAIT = 8 * 60_000
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

class Failure extends Error {}

function safeJson(text: string): any {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function parseFrame(frame: string): StreamEvent | null {
  const event: Partial<StreamEvent> = {}
  for (const line of frame.split('\n')) {
    if (line.startsWith('id: ')) event.id = Number(line.slice(4))
    else if (line.startsWith('event: ')) event.event = line.slice(7)
    else if (line.startsWith('data: ')) event.at = Number(safeJson(line.slice(6))?.at ?? 0)
  }
  return typeof event.id === 'number' && event.event ? (event as StreamEvent) : null
}

/* 启动一个子进程，标准输出与错误输出追加到日志文件 */
function launch(args: string[], env: NodeJS.ProcessEnv, logFile: string): Process {
  const fd = openSync(logFile, 'a', 0o600)
  const child = spawn(process.execPath, args, { env, cwd: SANDBOX_DIR, stdio: ['ignore', fd, fd] })
  closeSync(fd)
  return { pid: child.pid!, exit: new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal }))) }
}

/* 轮询到条件成立；超时抛出带说明的失败 */
async function waitFor<T>(label: string, probe: () => Promise<T | null | false | undefined>, timeoutMs: number): Promise<T> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const value = await probe().catch(() => null)
    if (value) return value
    if (Date.now() > deadline) throw new Failure(`${label}：在 ${Math.round(timeoutMs / 1000)} 秒内没有等到`)
    await sleep(400)
  }
}

/* 等一个承诺兑现；超时返回 null。定时器随手清掉，不让它拖住进程退出 */
async function within<T>(promise: Promise<T>, timeoutMs: number): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([promise, new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs)
    })])
  } finally {
    clearTimeout(timer)
  }
}

/* 先发一个信号，宽限后仍在则强制结束 */
async function stop(proc: Process, signal: NodeJS.Signals): Promise<void> {
  try {
    process.kill(proc.pid, signal)
  } catch {
    return
  }
  if (!(await within(proc.exit, 30_000))) {
    try {
      process.kill(proc.pid, 'SIGKILL')
    } catch {
      return
    }
    await within(proc.exit, 10_000)
  }
}

/* 增量读取一条事件流；断开后可以用已读到的序号续读 */
function subscribe(url: string, token: string, after = 0) {
  const events: StreamEvent[] = []
  const state = { ended: false }
  let wake = () => undefined as void
  const notify = () => wake()
  const req = httpRequest(url, { headers: { authorization: `Bearer ${token}`, 'last-event-id': String(after) } }, (res) => {
    let text = ''
    res.setEncoding('utf8')
    res.on('data', (chunk: string) => {
      text += chunk
      let index: number
      while ((index = text.indexOf('\n\n')) >= 0) {
        const frame = text.slice(0, index)
        text = text.slice(index + 2)
        const event = parseFrame(frame)
        if (event) events.push(event)
      }
      notify()
    })
    res.on('end', () => {
      state.ended = true
      notify()
    })
    res.on('error', () => {
      state.ended = true
      notify()
    })
  })
  req.on('error', () => {
    state.ended = true
    notify()
  })
  req.end()
  return {
    events,
    /* 返回是否等到；流提前结束或超时都返回 false */
    async until(predicate: (events: StreamEvent[]) => boolean, timeoutMs: number): Promise<boolean> {
      const deadline = Date.now() + timeoutMs
      while (!predicate(events) && !state.ended && Date.now() < deadline) {
        await new Promise<void>((resolve) => {
          wake = () => {
            clearTimeout(timer)
            resolve()
          }
          const timer = setTimeout(resolve, 200)
        })
      }
      return predicate(events)
    },
    close: () => req.destroy(),
  }
}

async function main(): Promise<number> {
  /* 临时状态目录、测试身份与空闲端口 */
  const stateDir = await mkdtemp(join(tmpdir(), 'plaza-queue-acceptance-'))
  await chmod(stateDir, 0o700)
  const tokens = { A: randomBytes(24).toString('hex'), B: randomBytes(24).toString('hex') }
  const identityFile = join(stateDir, 'test-identities.json')
  await writeFile(identityFile, JSON.stringify(tokens), { mode: 0o600 })
  const probe = createServer()
  const port = await new Promise<number>((resolve) => probe.listen(0, '127.0.0.1', () => resolve((probe.address() as { port: number }).port)))
  await new Promise<void>((resolve) => probe.close(() => resolve()))
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PLAZA_TASK_STATE_DIR: stateDir,
    PLAZA_TASK_API_PORT: String(port),
    PLAZA_TASK_TEST_IDENTITIES: identityFile,
    PLAZA_TASK_GLOBAL_SLOTS: '2',
    PLAZA_TASK_USER_SLOTS: '1',
  }
  const origin = `http://127.0.0.1:${port}`
  const base = `${origin}${API_PREFIX}`

  const checks: Check[] = []
  const add = (name: string, ok: boolean, detail = '') => {
    checks.push({ name, ok, detail })
    console.log(`${ok ? '通过' : '失败'}  ${name}${detail ? `  —  ${detail}` : ''}`)
  }

  /* 任务接口的调用：token 就是登录身份。接口返回的成品路径已带有接口前缀，其余路径相对于前缀 */
  const call = async (token: string | null, method: string, path: string, body?: unknown) => {
    const response = await fetch(path.startsWith('/api/') ? `${origin}${path}` : `${base}${path}`, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    })
    const bytes = Buffer.from(await response.arrayBuffer())
    const text = bytes.toString('utf8')
    return { status: response.status, headers: response.headers, bytes, text, json: safeJson(text) }
  }
  const submit = async (token: string, requestId: string, requestText = REQUEST) => {
    const response = await call(token, 'POST', '/tasks', { requestId, requestText })
    return { status: response.status, task: response.json?.task as TaskView | undefined }
  }
  const detail = async (token: string, id: string) => (await call(token, 'GET', `/tasks/${id}`)).json?.task as TaskView | undefined
  const listed = async (token: string) => ((await call(token, 'GET', '/tasks')).json?.tasks ?? []) as TaskView[]
  const lastEvent = async (token: string, id: string) => ((await call(token, 'GET', `/tasks/${id}/events`)).text.match(/event: (\S+)/g) ?? []).at(-1)?.slice(7) ?? ''
  const healthy = async () => (await fetch(`${base}/health`, { signal: AbortSignal.timeout(3000) }).then((response) => response.json() as Promise<{ ok: boolean; worker: unknown }>, () => null))
  /* 直接读任务库：事件以任务库为准，不用接口的补读结果自证 */
  const eventsOf = (taskId: string, after = 0) => {
    const db = new DatabaseSync(join(stateDir, 'queue.sqlite'), { readOnly: true })
    try {
      return (db.prepare('SELECT seq, at FROM task_event WHERE task_id=? AND seq>? ORDER BY seq').all(taskId, after) as { seq: number | bigint; at: number | bigint }[])
        .map((row) => ({ id: Number(row.seq), at: Number(row.at) }))
    } finally {
      db.close()
    }
  }
  const sandbox = new SandboxWorker({ image: await loadImageLock(WECHAT_IMAGE_LOCK_FILE) })
  /* 这个 runId 在 Docker 里还剩多少容器与工作卷 */
  const resources = async (runId: string) => {
    const found = await sandbox.list(runId).catch(() => ({ containers: ['无法查询 Docker'], volumes: ['无法查询 Docker'] }))
    return found.containers.length + found.volumes.length
  }

  let api: Process | null = null
  let worker: Process | null = null
  const tasks: Record<string, TaskView> = {}
  const keep = (name: string, task: TaskView) => {
    tasks[name] = task
    return task
  }
  /* 等到任务离开排队状态，并把最新状态写回 tasks 里的记录 */
  const started = (name: string, token: string) =>
    waitFor(`${name} 进入执行`, async () => {
      const current = await detail(token, tasks[name].id)
      if (current && current.status !== 'queued' && current.runId) return Object.assign(tasks[name], current)
      return null
    }, 60_000)
  const ended = (name: string, token: string) =>
    waitFor(`${name} 结束`, async () => {
      const current = await detail(token, tasks[name].id)
      if (current && TERMINAL.has(current.status)) return Object.assign(tasks[name], current)
      return null
    }, TASK_WAIT)

  try {
    /* 1. 启动 */
    api = launch(['bin/task-api.ts'], env, join(stateDir, 'api.log'))
    await waitFor('任务 API 就绪', async () => (await healthy())?.ok, 20_000)
    worker = launch(['bin/task-worker.ts'], env, join(stateDir, 'worker.log'))
    await waitFor('Worker 就绪', async () => Boolean((await healthy())?.worker), 20_000)
    add('任务 API 与常驻 Worker 在临时状态目录里就绪', true, `${base}；状态目录 ${stateDir}`)

    /* 2. 身份：没有身份一律拒绝，所有者只来自登录身份 */
    add('未登录的请求一律 401', (await call(null, 'GET', '/tasks')).status === 401)
    add('客户端不能指定所有者', (await call(tokens.A, 'POST', '/tasks', { requestId: 'acc-owner', requestText: REQUEST, ownerId: 'test:B' })).status === 400 && (await listed(tokens.A)).length === 0)

    /* 3. 并发与排队：A1、B1 占满全局名额，A2 等待 */
    const a1 = keep('A1', (await submit(tokens.A, 'acc-a1')).task!)
    const a2 = keep('A2', (await submit(tokens.A, 'acc-a2')).task!)
    const b1 = keep('B1', (await submit(tokens.B, 'acc-b1')).task!)
    await Promise.all([started('A1', tokens.A), started('B1', tokens.B)])
    /* B 的名额被 B1 占着：排队中的 B2 不会被领取，可以直接取消 */
    const b2 = keep('B2', (await submit(tokens.B, 'acc-b2')).task!)
    const cancelled = await call(tokens.B, 'POST', `/tasks/${b2.id}/cancel`)
    Object.assign(b2, cancelled.json?.task ?? {})
    await sleep(1500)
    const waiting = await detail(tokens.A, a2.id)
    add('A1、B1 同时执行，A2 排队', waiting?.status === 'queued' && waiting.runId === null, `全局 2、单人 1；A2 状态 ${waiting?.status}`)
    add('排队中的任务直接取消', cancelled.status === 202 && cancelled.json?.task?.status === 'cancelled', `B2 状态 ${cancelled.json?.task?.status}，从未被领取`)

    /* 4. 幂等与越权 */
    const replay = await submit(tokens.A, 'acc-a1')
    add('重复提交只对应一个任务', replay.status === 200 && replay.task?.id === a1.id && (await listed(tokens.A)).length === 2, `A 名下任务数 ${(await listed(tokens.A)).length}`)
    add('同一 requestId 换内容提交返回冲突', (await submit(tokens.A, 'acc-a1', `${REQUEST}（第二版）`)).status === 409)
    const cross = await Promise.all([call(tokens.B, 'GET', `/tasks/${a1.id}`), call(tokens.B, 'GET', `/tasks/${a1.id}/events`), call(tokens.B, 'POST', `/tasks/${a1.id}/cancel`)])
    add('B 拿着 A 的任务也查不到、订阅不了、取消不了', cross.every((item) => item.status === 404), `状态 ${cross.map((item) => item.status).join('、')}`)
    const mineA = await listed(tokens.A)
    const mineB = await listed(tokens.B)
    add('任务列表只含自己的任务', mineA.every((item) => !mineB.some((other) => other.id === item.id)) && mineB.length === 2 && mineA.length === 2)

    /* 5. API 强制退出与事件重连 */
    const stream = subscribe(`${base}/tasks/${a1.id}/events`, tokens.A)
    await stream.until((events) => events.length >= 2, 30_000)
    await sleep(3000)
    const before = stream.events.map((event) => event.id)
    const cursor = before.at(-1)!
    stream.close()
    add('API 关闭前读到的事件与任务库一致', before.join() === eventsOf(a1.id).filter((event) => event.id <= cursor).map((event) => event.id).join(), `${before.length} 条，游标 ${cursor}`)
    const stoppedAt = Date.now()
    await stop(api!, 'SIGKILL')
    api = null
    add('API 进程已被强制退出', !(await healthy()))
    /* 让 API 停一会儿：期间 Worker 与沙箱应当不受影响地继续执行 */
    await sleep(8000)
    const kept = await Promise.all([resources(a1.runId!), resources(b1.runId!)])
    api = launch(['bin/task-api.ts'], env, join(stateDir, 'api.log'))
    await waitFor('任务 API 重新就绪', async () => (await healthy())?.ok, 20_000)
    const restartedAt = Date.now()
    add('API 停止期间 Worker 与两个沙箱照常运行', kept.every((count) => count >= 1), `两个任务的沙箱资源 ${kept.join('、')}`)
    const resumed = subscribe(`${base}/tasks/${a1.id}/events`, tokens.A, cursor)
    const during = [...eventsOf(a1.id), ...eventsOf(b1.id)].filter((event) => event.at >= stoppedAt && event.at <= restartedAt)
    add('API 关闭期间任务继续推进', during.length > 0, `${during.length} 条事件写入任务库`)
    const again = await detail(tokens.A, a1.id)
    add('API 重启后原任务仍在，尝试不变', again?.status === 'running' && again?.attemptId === a1.attemptId, `A1 状态 ${again?.status}`)
    const denied = await Promise.all([call(tokens.B, 'GET', `/tasks/${a1.id}`), call(tokens.B, 'GET', `/tasks/${a1.id}/events`)])
    add('API 重启后跨所有者仍被拒绝', denied.every((item) => item.status === 404), `B 读 A1：${denied.map((item) => item.status).join('、')}`)
    /* 6. 交付、事件补齐与自动领取 */
    await Promise.all([ended('A1', tokens.A), ended('B1', tokens.B)])
    add('A1、B1 交付', a1.status === 'succeeded' && b1.status === 'succeeded', `A1 工具调用 ${a1.result?.turn.toolCalls ?? '-'}，B1 工具调用 ${b1.result?.turn.toolCalls ?? '-'}；失败原因 ${a1.error ?? b1.error ?? '无'}`)
    const complete = await resumed.until((events) => events.some((event) => event.event === `task.${a1.status}`), TASK_WAIT)
    /* 事件序号在所有任务之间共用，别的任务会占用其中的号。续读是否完整，看这个任务在游标之后的记录是否逐条收到 */
    const expected = eventsOf(a1.id, cursor).map((event) => event.id)
    const received = resumed.events.map((event) => event.id)
    add('事件重连后按游标补齐，与任务库逐条一致', complete && expected.length > 0 && received.join() === expected.join(), `游标 ${cursor} 之后任务库 ${expected.length} 条，续读收到 ${received.length} 条，最后一条 ${received.at(-1)}`)
    resumed.close()
    await started('A2', tokens.A)
    add('名额空出后 A2 被自动领取', a2.status === 'running', `A2 状态 ${a2.status}`)
    await ended('A2', tokens.A)
    add('A2 交付', a2.status === 'succeeded', `A2 工具调用 ${a2.result?.turn.toolCalls ?? '-'}；失败原因 ${a2.error ?? '无'}`)

    /* 7. 成品读取：网页、图片与压缩包只对所有者可读 */
    const webPath = a1.result?.delivery?.webPath ?? '/none'
    const zipPath = a1.result?.delivery?.downloadPaths?.[0] ?? '/none'
    const web = await call(tokens.A, 'GET', webPath)
    const images = (web.text.match(/assets\/page_\d+\.png/g) ?? []).length
    const image = await call(tokens.A, 'GET', `${webPath}assets/page_01.png`)
    const zip = await call(tokens.A, 'GET', zipPath)
    const zipFile = join(stateDir, 'A1.zip')
    await writeFile(zipFile, zip.bytes)
    const counted = zip.status === 200 ? await promisify(execFile)('python3', ['-I', '-c', 'import zipfile,sys; print(len([n for n in zipfile.ZipFile(sys.argv[1]).namelist() if n.endswith(".png")]))', zipFile]) : null
    const zipPngs = Number(counted?.stdout.trim() ?? -1)
    const csp = web.headers.get('content-security-policy') ?? ''
    add('成品网页与图片对所有者可读，纯图片页不带脚本', web.status === 200 && images > 0 && image.status === 200 && (image.headers.get('content-type') ?? '').startsWith('image/png') && csp.startsWith('sandbox allow-same-origin;') && !csp.includes('allow-scripts'), `网页 ${images} 张图，首页图片 ${image.status}`)
    add('压缩包与网页图片数一致', zip.status === 200 && zipPngs === images, `ZIP 内 ${zipPngs} 个 PNG`)
    const foreign = await Promise.all([call(tokens.B, 'GET', webPath), call(tokens.B, 'GET', `${webPath}assets/page_01.png`), call(tokens.B, 'GET', zipPath)])
    const own = await call(tokens.B, 'GET', b1.result?.delivery?.webPath ?? '/none')
    add('别人的网页、图片与压缩包一律 404', foreign.every((item) => item.status === 404) && own.status === 200, `B 读 A 的成品：${foreign.map((item) => item.status).join('、')}；B 读自己的：${own.status}`)

    /* 8. 取消执行中的任务 */
    const a3 = keep('A3', (await submit(tokens.A, 'acc-a3')).task!)
    await started('A3', tokens.A)
    const began = Date.now()
    const request = await call(tokens.A, 'POST', `/tasks/${a3.id}/cancel`)
    await waitFor('A3 已取消', async () => ((await detail(tokens.A, a3.id))?.status === 'cancelled' ? true : null), 90_000)
    Object.assign(a3, await detail(tokens.A, a3.id))
    add('取消执行中的任务：沙箱回收、结果不提供', request.status === 202 && (await resources(a3.runId!)) === 0 && a3.result === null && (await lastEvent(tokens.A, a3.id)) === 'task.cancelled', `从提出到结束 ${Math.round((Date.now() - began) / 1000)} 秒`)
    /* 9. 同一台机器只允许一个 Worker */
    const second = launch(['bin/task-worker.ts'], env, join(stateDir, 'worker-2.log'))
    const secondExit = await within(second.exit, 20_000)
    /* 没有按预期退出的话不能留着它：第二个 Worker 会和第一个争抢任务 */
    if (!secondExit) await stop(second, 'SIGKILL')
    add('同一台机器只允许一个 Worker', secondExit?.code === 1 && (await readFile(join(stateDir, 'worker-2.log'), 'utf8')).includes('已有 Worker'), `第二个 Worker 退出码 ${secondExit?.code}`)

    /* 10. Worker 被强制退出后的残留，由重启后的对账收尾 */
    const a4 = keep('A4', (await submit(tokens.A, 'acc-a4')).task!)
    await started('A4', tokens.A)
    await sleep(2000)
    await stop(worker!, 'SIGKILL')
    worker = null
    const orphan = await detail(tokens.A, a4.id)
    add('Worker 被强制退出后任务仍在执行、容器仍在', orphan?.status === 'running' && (await resources(a4.runId!)) >= 1, `A4 状态 ${orphan?.status}，沙箱资源 ${await resources(a4.runId!)}`)
    worker = launch(['bin/task-worker.ts'], env, join(stateDir, 'worker.log'))
    await waitFor('重启对账', async () => ((await detail(tokens.A, a4.id))?.status === 'interrupted' ? true : null), 90_000)
    Object.assign(a4, await detail(tokens.A, a4.id))
    add('重启后先回收旧容器，再把任务记为中断且不重跑', (await resources(a4.runId!)) === 0 && a4.attemptId === orphan?.attemptId && (await lastEvent(tokens.A, a4.id)) === 'task.interrupted', `A4 ${a4.status}：${a4.error}`)
    const a5 = keep('A5', (await submit(tokens.A, 'acc-a5')).task!)
    await started('A5', tokens.A)
    await ended('A5', tokens.A)
    add('对账之后 Worker 正常领取并交付新任务', a5.status === 'succeeded', `A5 工具调用 ${a5.result?.turn.toolCalls ?? '-'}；失败原因 ${a5.error ?? '无'}`)
  } catch (error) {
    add('验收脚本自身出错', false, error instanceof Error ? error.message : String(error))
  } finally {
    /* 收尾：先停 Worker（它会把进行中的尝试记为中断），再停 API，最后核对没有残留 */
    if (worker) await stop(worker, 'SIGTERM')
    if (api) await stop(api, 'SIGTERM')
    const runs = Object.values(tasks).filter((task) => task.runId)
    const left = (await Promise.all(runs.map((task) => resources(task.runId!)))).reduce((total, count) => total + count, 0)
    add('结束时没有残留的沙箱资源', left === 0, `核对 ${runs.length} 个运行`)
  }

  const failed = checks.filter((item) => !item.ok).length
  console.log(`\n验收完成：通过 ${checks.length - failed} 项，失败 ${failed} 项`)
  for (const [name, task] of Object.entries(tasks)) console.log(`${name}  ${task.id}  ${task.status}  运行 ${task.runId ?? '-'}`)
  console.log(`状态目录  ${stateDir}`)
  return failed ? 1 : 0
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    (code) => {
      process.exitCode = code
    },
    (error) => {
      process.exitCode = 1
      console.error(error instanceof Error ? error.message : String(error))
    },
  )
}

/* 验收入口共用的辅助：起停子进程、增量读取事件流、等待、查询沙箱资源、只读任务库。
   供 bin/queue-acceptance.ts 与 bin/pause-acceptance.ts 使用。 */

import { spawn } from 'node:child_process'
import { closeSync, openSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { loadImageLock, SandboxWorker } from '../src/sandbox.ts'
import { WECHAT_IMAGE_LOCK_FILE } from '../src/wechat.ts'

export interface Check {
  name: string
  ok: boolean
  detail: string
}

export interface TaskView {
  id: string
  status: string
  attemptId: string | null
  runId: string | null
  error: string | null
  checkpoint: { id: string; attemptId: string } | null
  resumes: number
  canResume: boolean
  result: { session: { sessionId: string } | null; resumed: boolean; gateway: { talentQueries: number }; turn: { toolCalls: number }; delivery: { webPath: string; downloadPaths: string[] } | null } | null
}

export interface StreamEvent {
  id: number
  event: string
  at: number
}

export interface Process {
  pid: number
  exit: Promise<{ code: number | null; signal: string | null }>
}

export const REQUEST = '广东省人工智能产业人才需求，供高职院校专业负责人阅读'
export const SANDBOX_DIR = fileURLToPath(new URL('..', import.meta.url))
export const TERMINAL = new Set(['succeeded', 'failed', 'cancelled', 'interrupted'])
/* 单个任务从领取到结束的最长等待 */
export const TASK_WAIT = 8 * 60_000
export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class Failure extends Error {}

export function safeJson(text: string): any {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function parseFrame(frame: string): StreamEvent | null {
  const event: Partial<StreamEvent> = {}
  for (const line of frame.split('\n')) {
    if (line.startsWith('id: ')) event.id = Number(line.slice(4))
    else if (line.startsWith('event: ')) event.event = line.slice(7)
    else if (line.startsWith('data: ')) event.at = Number(safeJson(line.slice(6))?.at ?? 0)
  }
  return typeof event.id === 'number' && event.event ? (event as StreamEvent) : null
}

/* 启动一个子进程，标准输出与错误输出追加到日志文件 */
export function launch(args: string[], env: NodeJS.ProcessEnv, logFile: string): Process {
  const fd = openSync(logFile, 'a', 0o600)
  const child = spawn(process.execPath, args, { env, cwd: SANDBOX_DIR, stdio: ['ignore', fd, fd] })
  closeSync(fd)
  return { pid: child.pid!, exit: new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal }))) }
}

/* 找一个当前空闲的回环端口 */
export async function freePort(): Promise<number> {
  const probe = createServer()
  const port = await new Promise<number>((resolve) => probe.listen(0, '127.0.0.1', () => resolve((probe.address() as { port: number }).port)))
  await new Promise<void>((resolve) => probe.close(() => resolve()))
  return port
}

/* 轮询到条件成立；超时抛出带说明的失败 */
export async function waitFor<T>(label: string, probe: () => Promise<T | null | false | undefined>, timeoutMs: number): Promise<T> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const value = await probe().catch((error) => {
      if (error instanceof Failure) throw error
      return null
    })
    if (value) return value
    if (Date.now() > deadline) throw new Failure(`${label}：在 ${Math.round(timeoutMs / 1000)} 秒内没有等到`)
    await sleep(400)
  }
}

/* 等一个承诺兑现；超时返回 null。定时器随手清掉，不让它拖住进程退出 */
export async function within<T>(promise: Promise<T>, timeoutMs: number): Promise<T | null> {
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
export async function stop(proc: Process, signal: NodeJS.Signals): Promise<void> {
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
export function subscribe(url: string, token: string, after = 0) {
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
    state,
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

/* 按登记镜像查询沙箱资源；只用于任务库里登记过的 runId */
export async function sandboxResources(): Promise<(runId: string) => Promise<number>> {
  const sandbox = new SandboxWorker({ image: await loadImageLock(WECHAT_IMAGE_LOCK_FILE) })
  return async (runId) => {
    const found = await sandbox.list(runId).catch(() => ({ containers: ['无法查询 Docker'], volumes: ['无法查询 Docker'] }))
    return found.containers.length + found.volumes.length
  }
}

/* 直接读任务库：事件与状态以任务库为准，不用接口的回读结果自证。每次调用打开一个只读连接 */
export function database(stateDir: string) {
  return <T>(run: (db: DatabaseSync) => T): T => {
    const db = new DatabaseSync(join(stateDir, 'queue.sqlite'), { readOnly: true })
    try {
      return run(db)
    } finally {
      db.close()
    }
  }
}

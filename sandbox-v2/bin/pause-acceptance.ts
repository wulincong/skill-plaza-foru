#!/usr/bin/env node
/* 第 4 步的可复验入口：在临时状态目录里启动真实的任务 API 与常驻 Worker，
   用测试身份验证排队暂停与终止、运行中在安全点暂停、同一任务续跑到新容器、Worker 重启、
   重复续跑、旧尝试的回执被拒，以及新增入口的所有者隔离。
     npm --prefix sandbox-v2 run pause:acceptance
   每次执行都新建一个 0700 的临时目录，结束后保留并打印位置。任务由已授权模型在 runsc 沙箱内真实执行。
   备份恢复、强制终止续跑中的尝试等故障演练由独立验收另行覆盖，这里不重复。 */

import { randomBytes } from 'node:crypto'
import { chmod, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { API_PREFIX } from '../src/task-api.ts'
import { TaskStore } from '../src/task-store.ts'
import {
  Failure,
  REQUEST,
  TASK_WAIT,
  TERMINAL,
  type Check,
  type Process,
  type TaskView,
  database,
  freePort,
  launch,
  safeJson,
  sandboxResources,
  sleep,
  stop,
  waitFor,
} from './acceptance-support.ts'

interface Row {
  status: string
  attempt_id: string | null
  run_id: string | null
  checkpoint_ref: string | null
  turn_input: string | null
  phase: string | null
  step: string | null
  resumes: number
  last_seq: number
  result: string | null
}

async function main(): Promise<number> {
  const stateDir = await mkdtemp(join(tmpdir(), 'plaza-pause-acceptance-'))
  await chmod(stateDir, 0o700)
  const tokens = { A: randomBytes(24).toString('hex'), B: randomBytes(24).toString('hex'), C: randomBytes(24).toString('hex') }
  const identityFile = join(stateDir, 'test-identities.json')
  await writeFile(identityFile, JSON.stringify(tokens), { mode: 0o600 })
  const port = await freePort()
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

  /* 接口返回的成品路径已带有接口前缀，其余路径相对于前缀 */
  const call = async (token: string | null, method: string, path: string, body?: unknown) => {
    const response = await fetch(path.startsWith('/api/') ? `${origin}${path}` : `${base}${path}`, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    })
    const text = Buffer.from(await response.arrayBuffer()).toString('utf8')
    return { status: response.status, headers: response.headers, text, json: safeJson(text) }
  }
  const submit = async (token: string, requestId: string) => (await call(token, 'POST', '/tasks', { requestId, requestText: REQUEST })).json?.task as TaskView
  const detail = async (token: string, id: string) => (await call(token, 'GET', `/tasks/${id}`)).json?.task as TaskView
  const lastEvent = async (token: string, id: string) => ((await call(token, 'GET', `/tasks/${id}/events`)).text.match(/event: (\S+)/g) ?? []).at(-1)?.slice(7) ?? ''
  const healthy = async () => (await fetch(`${base}/health`, { signal: AbortSignal.timeout(3000) }).then((response) => response.json() as Promise<{ ok: boolean; worker: unknown }>, () => null))
  const read = database(stateDir)
  const row = (id: string) => read((db) => db.prepare('SELECT status, attempt_id, run_id, checkpoint_ref, turn_input, phase, step, resumes, last_seq, result FROM task WHERE id=?').get(id) as Row | undefined)
  const events = (id: string) => read((db) => (db.prepare('SELECT kind FROM task_event WHERE task_id=? ORDER BY seq').all(id) as { kind: string }[]).map((item) => item.kind))
  const resources = await sandboxResources()

  let api: Process | null = null
  let worker: Process | null = null
  const tasks: Record<string, TaskView> = {}
  const keep = (name: string, task: TaskView) => {
    tasks[name] = task
    return task
  }
  const started = (name: string, token: string) =>
    waitFor(`${name} 进入执行`, async () => {
      const current = await detail(token, tasks[name].id)
      if (current && current.status !== 'queued' && current.runId) return Object.assign(tasks[name], current)
      return null
    }, 60_000)
  const ended = (name: string, token: string, status: string) =>
    waitFor(`${name} ${status}`, async () => {
      const current = await detail(token, tasks[name].id)
      if (current && current.status !== status && TERMINAL.has(current.status)) {
        throw new Failure(`${name} 预期 ${status}，实际 ${current.status}：${current.error ?? '详见任务回执'}`)
      }
      return current && current.status === status ? Object.assign(tasks[name], current) : null
    }, TASK_WAIT)

  try {
    /* 1. 启动，并让 A1、B1 占满两个名额，A2 排队 */
    api = launch(['bin/task-api.ts'], env, join(stateDir, 'api.log'))
    await waitFor('任务 API 就绪', async () => (await healthy())?.ok, 20_000)
    worker = launch(['bin/task-worker.ts'], env, join(stateDir, 'worker.log'))
    await waitFor('Worker 就绪', async () => Boolean((await healthy())?.worker), 20_000)
    const a1 = keep('A1', await submit(tokens.A, 'pause-a1'))
    const b1 = keep('B1', await submit(tokens.B, 'pause-b1'))
    const a2 = keep('A2', await submit(tokens.A, 'pause-a2'))
    await Promise.all([started('A1', tokens.A), started('B1', tokens.B)])
    add('任务 API、常驻 Worker 就绪，A1 与 B1 占满名额、A2 排队', (await detail(tokens.A, a2.id))?.status === 'queued', `状态目录 ${stateDir}`)

    /* 2. 排队中的任务立即暂停，不占名额；重复暂停不重复记账 */
    const paused = await call(tokens.A, 'POST', `/tasks/${a2.id}/pause`)
    Object.assign(a2, paused.json?.task ?? {})
    const again = await call(tokens.A, 'POST', `/tasks/${a2.id}/pause`)
    add('排队中的任务立即暂停', paused.status === 202 && a2.status === 'paused' && a2.runId === null && a2.canResume === true, `A2 状态 ${a2.status}`)
    add('重复暂停不重复记账', again.status === 202 && again.json?.task?.revision === paused.json?.task?.revision)

    /* 3. 新增入口的所有者隔离 */
    const cross = await Promise.all([
      call(tokens.B, 'POST', `/tasks/${a2.id}/pause`),
      call(tokens.B, 'POST', `/tasks/${a2.id}/resume`),
      call(tokens.B, 'POST', `/tasks/${a2.id}/cancel`),
      call(tokens.B, 'POST', `/tasks/${a1.id}/pause`),
    ])
    add('别人不能暂停、续跑或终止他人的任务', cross.every((item) => item.status === 404), `B 对 A 的任务：${cross.map((item) => item.status).join('、')}`)

    /* 4. 执行中的任务在安全点暂停：先记下请求，等取证完成、下一写作批次之前停下 */
    const began = Date.now()
    const request = await call(tokens.A, 'POST', `/tasks/${a1.id}/pause`)
    add('执行中的任务记下暂停请求', request.status === 202 && request.json?.task?.status === 'pausing', `A1 状态 ${request.json?.task?.status}`)
    await ended('A1', tokens.A, 'paused')
    const pausedRow = row(a1.id)!
    const first = { attemptId: pausedRow.attempt_id!, runId: pausedRow.run_id! }
    const kinds = events(a1.id)
    const manifest = pausedRow.checkpoint_ref ? JSON.parse(await readFile(join(stateDir, 'checkpoints', JSON.parse(pausedRow.checkpoint_ref).id, 'manifest.json'), 'utf8')) : null
    const firstRun = JSON.parse(await readFile(join(stateDir, 'runs', first.runId, 'run.json'), 'utf8')) as { gateway: { talentQueries: number }; sandbox: { containerId: string }; outcome: string }
    add(
      '在安全点停下并提交检查点',
      pausedRow.status === 'paused' && Boolean(manifest) && typeof pausedRow.turn_input === 'string' && pausedRow.phase === 'paused' && pausedRow.step === 'writing_required' && kinds.at(-1) === 'task.paused' && kinds.includes('task.pause_requested'),
      `用时 ${Math.round((Date.now() - began) / 1000)} 秒，停在 ${pausedRow.step}，业务阶段 ${pausedRow.phase}`,
    )
    add('暂停之前只取数一次', firstRun.gateway.talentQueries === 1 && firstRun.outcome === 'paused', `取数 ${firstRun.gateway.talentQueries} 次`)
    add('暂停后旧容器与工作卷已回收', (await resources(first.runId)) === 0, `运行 ${first.runId}`)
    add('检查点绑定任务、尝试与 Pi 会话', Boolean(manifest) && manifest.taskId === a1.id && manifest.attemptId === first.attemptId && typeof manifest.session?.sessionId === 'string' && manifest.files.length > 0, manifest ? `${manifest.files.length} 个文件，会话 ${manifest.session.sessionId}` : '没有清单')

    /* 5. 被暂停的任务不占名额：另一个账号拿到空出的名额 */
    const c1 = keep('C1', await submit(tokens.C, 'pause-c1'))
    await started('C1', tokens.C)
    add('被暂停的任务不占名额，另一个账号立即开始执行', c1.status === 'running', `C1 状态 ${c1.status}`)
    await Promise.all([ended('B1', tokens.B, 'succeeded'), ended('C1', tokens.C, 'succeeded')])
    add('其余任务照常交付', b1.status === 'succeeded' && c1.status === 'succeeded', `B1 工具调用 ${b1.result?.turn.toolCalls ?? '-'}，C1 工具调用 ${c1.result?.turn.toolCalls ?? '-'}`)

    /* 6. Worker 重启：暂停状态与检查点不受影响 */
    await stop(worker!, 'SIGKILL')
    worker = launch(['bin/task-worker.ts'], env, join(stateDir, 'worker.log'))
    await waitFor('Worker 重新就绪', async () => Boolean((await healthy())?.worker), 30_000)
    const kept = row(a1.id)
    add('Worker 重启后任务仍是暂停，检查点保留', kept?.status === 'paused' && kept.checkpoint_ref === pausedRow.checkpoint_ref, `A1 状态 ${kept?.status}`)

    /* 7. 续跑：重复调用只建一个尝试；同一任务在新容器里载入同一个 Pi 会话，不再取数 */
    const resumed = await call(tokens.A, 'POST', `/tasks/${a1.id}/resume`)
    const twice = await call(tokens.A, 'POST', `/tasks/${a1.id}/resume`)
    add('续跑让任务重新排队，重复续跑不报错也不多排队', resumed.status === 202 && resumed.json?.task?.status === 'queued' && [200, 202].includes(twice.status), `第一次 ${resumed.status}，第二次 ${twice.status}`)
    await started('A1', tokens.A)
    await ended('A1', tokens.A, 'succeeded')
    const finalRow = row(a1.id)!
    const result = JSON.parse(finalRow.result ?? '{}') as { session?: { sessionId?: string }; resumed?: boolean; gateway?: { talentQueries: number }; sandbox?: { containerId?: string } }
    add(
      '续跑是一次新的尝试：新的运行与容器，同一个 Pi 会话',
      finalRow.status === 'succeeded' && finalRow.resumes === 1 && finalRow.attempt_id !== first.attemptId && finalRow.run_id !== first.runId && Boolean(result.sandbox?.containerId && firstRun.sandbox.containerId && result.sandbox.containerId !== firstRun.sandbox.containerId) && result.session?.sessionId === manifest.session.sessionId,
      `会话 ${result.session?.sessionId}，续跑 ${finalRow.resumes} 次`,
    )
    add('续跑不重复取数', result.resumed === true && result.gateway?.talentQueries === 0, `取数 ${result.gateway?.talentQueries} 次`)
    const webPath = a1.result?.delivery?.webPath ?? '/none'
    const images = ((await call(tokens.A, 'GET', webPath)).text.match(/assets\/page_\d+\.png/g) ?? []).length
    add('续跑后交付 16 页成品', a1.status === 'succeeded' && images === 16, `网页 ${images} 张图`)
    add('只发生一次续跑与一次领取', events(a1.id).filter((kind) => kind === 'task.resumed').length === 1 && events(a1.id).filter((kind) => kind === 'task.claimed').length === 2)
    add('任务完成后检查点回收', finalRow.checkpoint_ref === null && !(await resources(finalRow.run_id!)), '引用已清除，沙箱已回收')

    /* 8. 旧尝试的回执与事件被拒：停下 Worker 后由验收进程持有租约，直接调用任务库。
       此时被拒只能是因为尝试号不对，而不是因为没有租约 */
    await stop(worker!, 'SIGTERM')
    worker = null
    const store = TaskStore.open(stateDir)
    const held = store.acquireLease({ workerId: 'acceptance', pid: process.pid }) === 'acquired'
    const before = row(a1.id)!
    const ref = JSON.parse(pausedRow.checkpoint_ref ?? '{}')
    const rejected = [
      store.finish({ taskId: a1.id, attemptId: first.attemptId, workerId: 'acceptance', status: 'succeeded' }),
      store.appendEvent({ taskId: a1.id, attemptId: first.attemptId, workerId: 'acceptance', kind: 'task.tool', payload: {} }),
      store.commitPause({ taskId: a1.id, attemptId: first.attemptId, workerId: 'acceptance', checkpoint: ref, turnInput: '{}' }),
    ]
    const after = row(a1.id)!
    add('旧尝试写不回终态、事件与检查点', held && rejected.every((value) => value === null) && after.status === before.status && after.last_seq === before.last_seq && after.result === before.result, '任务状态与事件游标都没有变化')
    let denied = false
    try {
      store.claimNext({ workerId: 'nobody', globalSlots: 2, userSlots: 1 })
    } catch {
      denied = true
    }
    add('没有活动租约的调用不能领取', denied)
    store.releaseLease('acceptance')
    store.close()

    /* 9. 排队暂停之后终止：Worker 已停，新任务只会排队 */
    const a3 = keep('A3', await submit(tokens.A, 'pause-a3'))
    const hold = await call(tokens.A, 'POST', `/tasks/${a3.id}/pause`)
    const gone = await call(tokens.A, 'POST', `/tasks/${a3.id}/cancel`)
    Object.assign(a3, gone.json?.task ?? {})
    add('排队中暂停的任务可以终止', hold.status === 202 && hold.json?.task?.status === 'paused' && gone.status === 202 && gone.json?.task?.status === 'cancelled' && (await lastEvent(tokens.A, a3.id)) === 'task.cancelled', `A3 ${hold.json?.task?.status} → ${gone.json?.task?.status}`)
    add('已结束的任务不能再暂停或续跑', (await call(tokens.A, 'POST', `/tasks/${a3.id}/pause`)).status === 409 && (await call(tokens.A, 'POST', `/tasks/${a3.id}/resume`)).status === 409)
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
  for (const [name, task] of Object.entries(tasks)) {
    const current = row(task.id)
    console.log(`${name}  ${task.id}  ${current?.status ?? task.status}  运行 ${current?.run_id ?? '-'}`)
  }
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

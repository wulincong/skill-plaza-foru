#!/usr/bin/env node
/* 常驻 Worker 的进程入口：领取任务库里的排队任务，在 runsc 沙箱内执行，并写回进度与终态。
     node sandbox-v2/bin/task-worker.ts
   PLAZA_TASK_STATE_DIR        与任务 API 相同的状态目录
   PLAZA_TASK_GLOBAL_SLOTS     全机同时执行的任务数，缺省 2
   PLAZA_TASK_USER_SLOTS       每人同时执行的任务数，缺省 1
   执行只走 runsc 沙箱，不回退到宿主 Pi；同一台机器同一时间只有一个 Worker。 */

import { errorMessage } from '../src/errors.ts'
import { runTaskWorker } from '../src/task-worker.ts'
import { TaskStore } from '../src/task-store.ts'
import { DEFAULT_STATE_DIR } from './task-api.ts'

function slots(name: string, fallback: number): number {
  const raw = process.env[name]?.trim()
  if (!raw) return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 1 || value > 32) throw new Error(`${name} 必须是 1–32 的整数`)
  return value
}

async function main(): Promise<number> {
  process.umask(0o077)
  const stateDir = process.env.PLAZA_TASK_STATE_DIR?.trim() || DEFAULT_STATE_DIR
  const store = TaskStore.open(stateDir)
  const worker = await runTaskWorker({ store, globalSlots: slots('PLAZA_TASK_GLOBAL_SLOTS', 2), userSlots: slots('PLAZA_TASK_USER_SLOTS', 1) })
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void worker.stop().then(
        () => store.close(),
        () => undefined,
      )
    })
  }
  const failure = await worker.failure
  store.close()
  /* 无法确认沙箱回收而停机时以失败退出：任务保持原状并占着名额，重启后的对账会先把它收尾 */
  return failure ? 1 : 0
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    (code) => {
      process.exitCode = code
    },
    (error) => {
      process.exitCode = 1
      console.error(errorMessage(error))
    },
  )
}

#!/usr/bin/env node
import { resolveStateDir } from './task-api.ts'
import { TaskStore } from '../src/task-store.ts'

/* 与其他可执行入口一样，只有被直接调用时才执行；被加载时不产生任何副作用 */
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const [command, ...extra] = process.argv.slice(2)
  if (extra.length || !['status','drain','open'].includes(command)) {
    console.error('用法：node sandbox-v2/bin/task-admission.ts status|drain|open')
    process.exitCode = 2
  } else {
    process.umask(0o077)
    const store = TaskStore.open(resolveStateDir())
    try {
      if (command !== 'status') store.setDraining(command === 'drain')
      console.log(JSON.stringify({ draining: store.isDraining(), active: store.active().length }))
    } finally { store.close() }
  }
}

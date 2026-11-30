#!/usr/bin/env node
import { resolveStateDir } from './task-api.ts'
import { TaskStore } from '../src/task-store.ts'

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

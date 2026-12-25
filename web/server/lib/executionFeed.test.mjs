import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ExecutionTracker, readLegacyExecution } from './execution.ts'
import { ExecutionFeed } from './executionFeed.ts'
import { restoreTaskSteps } from './sandboxChat.ts'

const first = { thinking: [], tools: [{ id:'a', tool:'read', state:'active' }] }
const second = { thinking: [{ startedAt:11, endedAt:15 }], tools: [] }
const updated = { thinking: [], tools: [{ id:'a', tool:'read', state:'completed' }] }

class Tab extends EventEmitter {
  frames = []
  writeHead(status) { this.status = status; return this }
  write(data) { if (data.startsWith('data: ')) this.frames.push(JSON.parse(data.slice(6))) }
  end(data) { this.final = data; this.emit('close') }
}

test('tabs replay each step once and closing one leaves the other subscribed', t => {
  const feed = new ExecutionFeed()
  t.after(() => feed.finish())
  const a = new Tab(), b = new Tab()
  feed.subscribe(a)
  feed.publish(0, first)
  feed.publish(1, second)
  a.emit('close')
  feed.publish(0, updated)
  feed.subscribe(b)
  assert.equal(a.frames.length, 2)
  assert.deepEqual(b.frames, [
    { type:'execution', index:0, step:updated, version:3 },
    { type:'execution', index:1, step:second, version:3 },
  ])
  feed.publish(3, first)
  feed.publish(2, second)
  feed.finish()
  feed.publish(0, first)
  assert.equal(b.frames.length, 3)
  assert.equal(b.frames.at(-1).version, 4)
  assert.equal(b.final, 'data: [DONE]\n\n')
  assert.deepEqual(feed.steps, [updated, second, second])
  const late = new Tab()
  feed.subscribe(late)
  assert.equal(late.status, 204)
})

test('old terminal events retain only observed tool outcomes and newer steps take precedence', () => {
  const old = [{seq:8, kind:'task.tool', payload:{tool:'read', isError:false, args:'secret'}},
    {seq:9, kind:'task.tool', payload:{tool:'bash', isError:true, result:'secret'}}]
  assert.deepEqual(restoreTaskSteps(old), [{thinking:[],tools:[
    {id:'event-8', tool:'read', state:'completed'}, {id:'event-9', tool:'bash', state:'failed'},
  ]}])
  const event = (index, step) => ({kind:'task.execution',payload:{index,step}})
  assert.deepEqual(restoreTaskSteps([...old,event(0,first),event(1,second),event(0,updated)]), [updated,second])
  assert.equal(restoreTaskSteps([]), undefined)
})

test('only safe public text joins the saved execution snapshot', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-execution-'))
  t.after(() => rm(dir, {recursive:true,force:true}))
  const tracker = new ExecutionTracker()
  for (const text of ['先查看 /work/uploads/file', 'Bearer credential', '核对候选岗位']) {
    tracker.accept({type:'message_start',message:{role:'assistant'}}, 0)
    tracker.accept({type:'message_end',message:{role:'assistant',content:[
      {type:'thinking',thinking:'private'}, {type:'text',text}, {type:'toolCall',id:text,arguments:{secret:true}},
    ]}}, 1)
  }
  const path = join(dir,'events.jsonl')
  const saved = JSON.stringify({kind:'note', sandboxExecution:tracker.steps})
  assert.doesNotMatch(saved, /private|secret|credential|uploads/)
  await writeFile(path, saved+'\n')
  assert.deepEqual((await readLegacyExecution(path)).map(step=>step.note), [undefined, undefined, '核对候选岗位'])
})

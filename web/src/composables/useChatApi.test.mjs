import assert from 'node:assert/strict'
import { test } from 'node:test'
import { streamChat } from './useChatApi.ts'

const frame = event => `data: ${JSON.stringify(event)}\n\n`

function mockStream(t, chunks) {
  t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk))
      controller.close()
    },
  })))
}

const request = onEvent => ({ skill: 'doc-translate', messages: [{ role: 'user', content: '翻译为中文' }], onEvent })

test('fragmented SSE delivers the real PDF link and skips malformed JSON', async t => {
  const events = []
  const data = frame({ type: 'text', delta: '完成' }) + 'data: invalid\n\n'
    + frame({ type: 'done', content: '译文已生成', reportUrl: '/api/reports/real' })
  mockStream(t, [data.slice(0, 9), data.slice(9, 40), data.slice(40)])
  await streamChat(request(event => events.push(event)))
  assert.equal(events.length, 2)
  assert.equal(events[1].reportUrl, '/api/reports/real')
})

test('SSE error propagates even without an error handler', async t => {
  mockStream(t, [frame({ type: 'error', message: '编译失败' })])
  await assert.rejects(streamChat(request(() => {})), /编译失败/)
})

test('callback errors are not swallowed as JSON errors', async t => {
  mockStream(t, [frame({ type: 'error', message: '服务失败' })])
  await assert.rejects(streamChat(request(() => { throw new Error('用户可见错误') })), /用户可见错误/)
})

test('disconnect before done is a failure even after partial text', async t => {
  mockStream(t, [frame({ type: 'text', delta: '正在翻译' })])
  await assert.rejects(streamChat(request(() => {})), /连接提前断开/)
})

test('HTTP rejection preserves the backend reason', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: '未知的 skill' }, { status: 400 }))
  await assert.rejects(streamChat(request(() => {})), /未知的 skill/)
})

test('website and download links survive fragmented done frames', async t => {
  const payload = { type: 'done', content: '完成', webLinks: [{ name: '网页', url: 'https://example.com/p/id/0/' }], downloads: [{ name: '交付包', url: '/api/deliveries/id/files/0' }] }
  const data = frame(payload), events = []
  mockStream(t, [data.slice(0, 45), data.slice(45)])
  await streamChat(request(event => events.push(event)))
  assert.deepEqual(events.at(-1), payload)
})

test('a committed background job ends the submission stream without a generated answer', async t => {
  const accepted = { type: 'accepted', task: { requestId: 'req', state: 'queued' } }
  mockStream(t, [frame(accepted)])
  const events = []
  await streamChat({ ...request(e => events.push(e)), background:true })
  assert.deepEqual(events,[accepted])
  assert.equal(JSON.parse(fetch.mock.calls[0].arguments[1].body).background,true)
})

test('reconnection checks are read-only and only explicit stop sends an interrupt', async t => {
  const { activeChats, submissionStatus, interruptSubmission } = await import('./interruptedTask.ts')
  const calls = []
  t.mock.method(globalThis,'fetch', async (url, opts) => {
    calls.push([opts.method ?? 'GET',url])
    return Response.json({active:[],state:'settling'})
  })
  const task = {sessionId:'s',requestId:'r'}
  await activeChats()
  await submissionStatus(task)
  await interruptSubmission(task)
  assert.deepEqual(calls,[
    ['GET','/api/conversations/active'],
    ['GET','/api/conversations/session/s/status/r'],
    ['POST','/api/conversations/session/s/interrupt/r'],
  ])
})

test('execution subscription ignores heartbeats and other frames, reads split updates and never submits', async t => {
  const { subscribeExecution } = await import('./interruptedTask.ts')
  const event = {type:'execution',index:0,step:{thinking:[],tools:[]},version:4}
  const data = ': ping\n\n' + frame({type:'text', delta:'ignore'}) + frame(event) + 'data: [DONE]\n\n'
  mockStream(t,[data.slice(0,11),data.slice(11,62),data.slice(62)])
  const events = []
  const {signal} = new AbortController()
  await subscribeExecution({sessionId:'s',requestId:'r'}, signal, e => events.push(e))
  assert.deepEqual(events,[event])
  assert.equal(fetch.mock.calls.length,1)
  const [url,opts] = fetch.mock.calls[0].arguments
  assert.equal(url,'/api/conversations/session/s/execution/r')
  assert.equal(opts.method ?? 'GET','GET')
  assert.equal(opts.signal,signal)
})

test('selected skills remain ordered and share a single request and session',async t=>{
  mockStream(t,[frame({type:'accepted',task:{state:'queued'}})])
  const skills = ['resume-police','ai-interview']
  await streamChat({...request(()=>{}),skill:skills[0],skills,sessionId:'same',background:true})
  assert.equal(fetch.mock.calls.length,1)
  const body = JSON.parse(fetch.mock.calls[0].arguments[1].body)
  assert.equal(body.sessionId,'same')
  assert.equal(body.skill,skills[0])
  assert.deepEqual(body.skills,skills)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deriveConversation, deriveSessionConversation, stripUserPrompt } from './conversation.ts'

const wrappers = [{ prefix: '/skill:doc-translate ', suffix: '' }, { prefix: '', suffix: '' }]
const message = (role, ...parts) => ({ role, parts })
const text = value => ({ type: 'text', text: value })
const tool = name => ({ type: 'tool', tool: name, startedAt: 100, endedAt: 200, state: { status: 'completed', input: 'PRIVATE COMMAND', output: 'PRIVATE OUTPUT' } })

test('expanded skill is stripped before the empty continuation wrapper can match', () => {
  const input = '<skill name="doc-translate" location="/private/SKILL.md">\nSYSTEM RULES\n</skill>\n\n请翻译一下这个文档\n\n用户已上传附件 uploads/endtoend.pdf（endtoend.pdf），文件在当前工作目录内，请先读取该文件再继续任务。'
  assert.equal(stripUserPrompt(input, wrappers), '请翻译一下这个文档')
  assert.equal(stripUserPrompt('/skill:doc-translate 翻译为中文', wrappers), '翻译为中文')
})

test('backend suffixes and inline attachment content are absent from the user bubble', () => {
  assert.equal(stripUserPrompt('请检查\n\n[附件 简历（uploads/resume.md）内容]\nPRIVATE RESUME\nCONTRACT', [{ prefix: '', suffix: '\nCONTRACT' }]), '请检查')
  assert.equal(stripUserPrompt('PREFIX 用户原话 SUFFIX', [{ prefix: 'PREFIX ', suffix: ' SUFFIX' }]), '用户原话')
})

test('one user turn contains one final answer and all tools/narration in process', () => {
  const trace = { messages: [
    message('system', text('SYSTEM SECRET')),
    message('user', text('开始')),
    message('assistant', text('先读取文档。'), { ...tool('read'), state: {
      status: 'completed', input: { path: 'PRIVATE PATH', purpose: '确认原文结构' },
    } }),
    message('toolResult', text('PRIVATE OUTPUT')),
    message('assistant', { type: 'reasoning', text: 'HIDDEN REASONING' }, tool('bash')),
    message('assistant', text('已确认结构，开始生成。'), tool('write')),
    message('assistant', text('译文已完成。')),
  ] }
  const turns = deriveConversation(trace, [])
  assert.equal(turns.length, 2)
  assert.equal(turns[1].text, '译文已完成。')
  assert.deepEqual(turns[1].process, ['先读取文档。', '已确认结构，开始生成。'])
  assert.equal(turns[1].tools.length, 3)
  assert.equal(turns[1].tools[0].startedAt, 100)
  assert.deepEqual(turns[1].execution.flatMap(s => s.tools.map(t => t.purpose)), ['确认原文结构', undefined, undefined])
  assert.doesNotMatch(JSON.stringify(turns), /SYSTEM SECRET|HIDDEN REASONING|PRIVATE/)
})

test('multiple user turns keep their own final answer, tools and process', () => {
  const turns = deriveConversation({ messages: [
    message('user', text('第一问')), message('assistant', text('第一答')),
    message('user', text('第二问')), message('assistant', text('查一下。'), tool('read')), message('assistant', text('第二答')),
  ] }, [])
  assert.deepEqual(turns.map(turn => turn.text), ['第一问', '第一答', '第二问', '第二答'])
  assert.equal(turns[1].tools, undefined)
  assert.equal(turns[3].tools.length, 1)
})

test('interrupted tool chain does not promote narration into a final answer', () => {
  const turns = deriveConversation({ messages: [message('user', text('运行')), message('assistant', text('准备读取。'), tool('read')), message('assistant', tool('bash'))] }, [])
  assert.equal(turns[1].text, '')
  assert.deepEqual(turns[1].process, ['准备读取。'])
  assert.equal(turns[1].tools.length, 2)
})

test('saved original input wins over prompt parsing and preserves literal skill markup', () => {
  const original = '<skill name="demo" location="example">用户自己写的标签</skill>'
  const turns = deriveConversation({ messages: [message('user', text('BACKEND WRAPPER')), message('assistant', text('完成'))] }, wrappers, [{ text: original, attachments: ['原文.pdf'] }])
  assert.equal(turns[0].text, original + '\n[附件] 原文.pdf')
})

test('mismatched original input count falls back rather than assigning another user turn', () => {
  const turns = deriveConversation({ messages: [message('user', text('/skill:doc-translate 原文'))] }, wrappers, [{ text: '另一问' }, { text: '尚未发送' }])
  assert.equal(turns[0].text, '原文')
})

test('history keeps delivery links on their own answer after a follow-up', () => {
  const webLinks = [{ name: '报告', url: 'https://example.com/p/id/0/' }]
  const downloads = [{ name: '交付包', url: 'https://example.com/api/deliveries/id/files/0' }]
  const turns = deriveConversation({ messages: [
    message('user', text('生成报告')), message('assistant', text('完成')),
    message('user', text('解释一下')), message('assistant', text('解释')),
  ] }, [], [{ text: '生成报告', webLinks, downloads }, { text: '解释一下' }])
  assert.deepEqual(turns[1].webLinks, webLinks)
  assert.deepEqual(turns[1].downloads, downloads)
  assert.equal(turns[3].webLinks, undefined)
})

test('client history survives a new engine and deduplicates resumed cumulative snapshots', () => {
  const downloads = [{ name: '交付包', url: '/api/deliveries/id/files/0' }]
  const records = [
    { runId: 'a', ts: '01', clientSessionId: 'client', engineSessionId: 'engine-1', skill: 'general', userMessage: '生成报告', downloads },
    { runId: 'b', ts: '02', clientSessionId: 'client', engineSessionId: 'engine-2', skill: 'general', userMessage: '继续' },
    { runId: 'c', ts: '03', clientSessionId: 'client', engineSessionId: 'engine-3', skill: 'general', userMessage: '解释' },
    { runId: 'other', ts: '00', clientSessionId: 'other', skill: 'general', userMessage: 'PRIVATE OTHER' },
  ]
  const traces = {
    a: { session: { id: 'pi-old' }, messages: [message('user', text('WRAPPER')), message('assistant', text('报告完成'))] },
    b: { session: { id: 'pi-new' }, messages: [message('user', text('继续')), message('assistant', text('继续完成'))] },
    c: { session: { id: 'pi-new' }, messages: [message('user', text('继续')), message('assistant', text('继续完成')), message('user', text('解释')), message('assistant', text('说明'))] },
  }
  const turns = deriveSessionConversation(records[2], records, run => traces[run.runId], () => [])
  assert.deepEqual(turns.map(turn => turn.text), ['生成报告', '报告完成', '继续', '继续完成', '解释', '说明'])
  assert.deepEqual(turns[1].downloads, downloads)
  assert.equal(turns[3].downloads, undefined)
  assert.deepEqual(deriveSessionConversation(records[0], records, run => traces[run.runId], () => []).map(turn => turn.text), ['生成报告', '报告完成'])
})

test('missing or empty trace preserves saved messages and published links without inventing answers', () => {
  const downloads = [{ name: '文件', url: '/download' }]
  const record = { runId: 'missing', ts: '01', clientSessionId: 'client', userMessage: '原始问题', attachments: ['file.pdf'], downloads }
  for (const trace of [null, { messages: [] }]) {
    const turns = deriveSessionConversation(record, [record], () => trace, () => [])
    assert.equal(turns[0].text, '原始问题\n[附件] file.pdf')
    assert.deepEqual(turns[1], { role: 'assistant', text: '', webLinks: undefined, downloads })
  }
})

test('a later cumulative snapshot recovers a missing earlier trace without duplicating messages', () => {
  const records = [
    { runId: 'a', ts: '01', clientSessionId: 'client', engineSessionId: 'engine', userMessage: '第一问' },
    { runId: 'b', ts: '02', clientSessionId: 'client', engineSessionId: 'engine', userMessage: '第二问' },
  ]
  const trace = { session: { id: 'native' }, messages: [message('user', text('第一问')), message('assistant', text('第一答')), message('user', text('第二问')), message('assistant', text('第二答'))] }
  const turns = deriveSessionConversation(records[1], records, run => run.runId === 'a' ? null : trace, () => [])
  assert.deepEqual(turns.map(turn => turn.text), ['第一问', '第一答', '第二问', '第二答'])
})


test('refresh before dispatch keeps the unsent input between its own surrounding turns', () => {
  const runs = ['a', 'b', 'c'].map(runId => ({
    runId, ts: runId, clientSessionId: 'client', engineSessionId: 'engine',
    userMessage: runId === 'c' ? '继续任务' : runId, promptNotSent: runId === 'b',
  }))
  const first = [message('user', text('a')), message('assistant', text('第一答'))]
  const traces = [first, first, [...first, message('user', text('PRIVATE RESUME PROMPT')), message('assistant', text('已继续'))]]
  const load = run => ({ session: { id: 'pi' }, messages: traces[runs.indexOf(run)] })
  assert.deepEqual(deriveSessionConversation(runs[1], runs, load, () => []).map(t => t.text), ['a', '第一答', 'b'])
  assert.deepEqual(deriveSessionConversation(runs[2], runs, load, () => []).map(t => t.text), ['a', '第一答', 'b', '继续任务', '已继续'])
})

test('a report continuation in exported Pi parts keeps the webpage and downloads on the correct reply', () => {
  const original = [{ name: '报告正文', url: '/api/deliveries/first/files/0' }]
  const revised = [{ name: '报告正文', url: '/api/deliveries/second/files/0' }]
  const webpage = [{ name: '报告网页版', url: '/p/site/0/' }]
  const first = { runId: 'first', ts: '01', clientSessionId: 'client', engineSessionId: 'pi', userMessage: '生成报告', downloads: original }
  const second = { ...first, runId: 'second', ts: '02', userMessage: '生成网页版报告', reportContinuations: 1, webLinks: webpage, downloads: revised }
  const firstMessages = [message('user', text('包装后的第一问')), message('assistant', text('初稿完成'))]
  const both = [...firstMessages, message('user', text('包装后的第二问')), message('assistant', text('准备网页')),
    message('user', text('[plaza:report-'), text('continue:second]\n核验本轮产物')), message('assistant', text('网页版已完成'))]
  const turns = deriveSessionConversation(second, [first, second], run => ({ messages: run === first ? firstMessages : both }), () => [])
  assert.deepEqual(turns.map(t => [t.role, t.runId, t.text]), [
    ['user', 'first', '生成报告'], ['assistant', 'first', '初稿完成'],
    ['user', 'second', '生成网页版报告'], ['assistant', 'second', '网页版已完成'],
  ])
  assert.deepEqual(turns[1].downloads, original)
  assert.equal(turns[1].webLinks, undefined)
  assert.deepEqual(turns[3].webLinks, webpage)
  assert.deepEqual(turns[3].downloads, revised)
})

test('detached sandbox turns retain text, decisions and links exactly once after reconnect', () => {
  const rows = ['已记录第一问', '请选方案', '已导出'].map((localReply, i) => ({
    runId: 'turn-' + i, ts: '2026-12-24T01:00:0' + i + 'Z', clientSessionId: 'same',
    engine: 'pi', protocol:'plaza', skill:'course-scheduling', outcome:'success',
    userMessage:'问题'+i, localReply, durationMs:100,
  }))
  rows[1].question = { type:'single', question:'请选方案', options:[] }
  rows[2].downloads = [{ name:'课表', url:'/api/deliveries/1' }]
  const turns = deriveSessionConversation(rows[2], rows, () => null, () => [])
  assert.equal(turns.length, 6)
  assert.equal(turns[1].text, '已记录第一问')
  assert.deepEqual(turns[3].question, rows[1].question)
  assert.equal(turns[5].text, '已导出')
  assert.deepEqual(turns[5].downloads, rows[2].downloads)
})

test('restored assistant turns keep their own skill across switches and refresh', () => {
  const runs = ['general','resume-police','general'].map((skill,i)=>({
    runId:'r'+i, ts:'0'+i, clientSessionId:'same', engine:'pi', outcome:'success',
    userMessage:'问题'+i, localReply:'回答'+i, skill,
  }))
  const turns = deriveSessionConversation(runs[2],runs,()=>null,()=>[])
  assert.deepEqual(turns.filter(t=>t.role==='assistant').map(t=>t.skill),runs.map(r=>r.skill))
})

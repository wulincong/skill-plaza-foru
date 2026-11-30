import assert from 'node:assert/strict'
import test from 'node:test'
import { CapabilityError, knowledgeLibraries, queryKnowledge, queryWeb } from '../src/shared-capabilities.ts'

test('知识库授权取自宿主配置，分别合并按账号与公共库登记的范围', async t => {
  const original = process.env.PLAZA_TASK_KB_GRANTS
  t.after(() => {
    if (original === undefined) delete process.env.PLAZA_TASK_KB_GRANTS
    else process.env.PLAZA_TASK_KB_GRANTS = original
  })
  delete process.env.PLAZA_TASK_KB_GRANTS
  assert.deepEqual(knowledgeLibraries('test:A'), [])
  await assert.rejects(queryKnowledge('test:A', { operation: 'bases' }, new AbortController().signal), { status: 403 })
  process.env.PLAZA_TASK_KB_GRANTS = JSON.stringify({ '*': ['common'], 'test:A': ['private-a', 'common'] })
  assert.deepEqual(knowledgeLibraries('test:A'), ['common', 'private-a'])
  assert.deepEqual(knowledgeLibraries('test:B'), ['common'])
  assert.deepEqual(knowledgeLibraries(undefined), [])
  for (const invalid of ['{', '[]', '{"test:A":"all"}', '{"test:A":[""]}']) {
    process.env.PLAZA_TASK_KB_GRANTS = invalid
    assert.throws(() => knowledgeLibraries('test:A'), error => error instanceof CapabilityError && error.status === 503)
  }
})

test('联网检索拒绝无效请求，公开网页下载拒绝回环地址', async () => {
  const signal = new AbortController().signal
  for (const args of [{ query: '' }, { query: '教育', count: 99 }]) {
    await assert.rejects(queryWeb('search', args, signal), { status: 400 })
  }
  await assert.rejects(queryWeb('fetch', { url: 'file:///test' }, signal), { status: 400 })
  await assert.rejects(queryWeb('fetch', { url: 'http://127.0.0.1/' }, signal), { status: 422 })
})

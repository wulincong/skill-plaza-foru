import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadSkillRegistry } from '../src/skill-registry.ts'
import { attachmentsOf, prepareMaterials } from '../src/materials.ts'
import { loadUpload } from '../../web/server/lib/sandboxChat.ts'
import { pdfNote } from '../src/documents.ts'

async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-materials-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

test('公开十个智能体，通用对话和内部政策工具不参加公开列表', async () => {
  const registry = await loadSkillRegistry()
  assert.deepEqual(
    registry.listed().map((x) => x.id),
    [
      'ai-interview',
      'career-guidance',
      'course-development',
      'course-scheduling',
      'industry-education-report',
      'resume-police',
      'student-learning',
      'tech-forecast',
      'training-program-design',
      'wechat-report',
    ],
  )
  for (const spec of registry.listed())
    assert.ok(spec.launch.extensions.some((path) => path.endsWith('/document-tools.mjs')))
})

test('九表排课不丢表，拒绝重复文件和越界路径', async (t) => {
  const dir = await temporary(t)
  const files = Array.from({ length: 9 }, (_, i) => ({ name: i + '-教学任务.csv', dataBase64: 'MQ==' }))
  const attachments = attachmentsOf(files)
  assert.equal(attachments.length, 9)
  assert.throws(() => attachmentsOf([...files, ...files]), /最多/)
  assert.throws(() => attachmentsOf([files[0], files[0]]), /附件/)
  const { mounts } = await prepareMaterials(
    { history: [], attachments },
    'course-scheduling',
    dir,
    join(dir, 'input'),
    new AbortController().signal,
  )
  assert.equal(await readFile(join(mounts[0].hostPath, 'uploads', files[8].name), 'utf8'), '1')
  assert.equal(mounts[0].target, '/input/materials')
  await mkdir(join(dir, 'uploads'))
  await writeFile(join(dir, 'a.txt'), 'sensitive')
  await symlink('../a.txt', join(dir, 'uploads', 'a.txt'))
  await assert.rejects(loadUpload(dir, 'uploads/a.txt'), /路径/)
  await assert.rejects(loadUpload(dir, 'uploads/../a.txt'), /路径/)
})

test('只从既有会话的受信缓存复用 PDF 正文，截断和空页须标注', async (t) => {
  const root = await temporary(t)
  const dir = join(root, 'runs', 'old', 'extracted')
  await mkdir(dir, { recursive: true })
  const key = 'pdf-v1-' + createHash('sha256').update('abc').digest('hex') + '.json'
  const result = {
    pages: [
      { page: 1, text: '18 条测试用例', method: 'ocr' },
      { page: 2, text: '', method: 'text' },
    ],
    total: 3,
    skipped: [2],
    truncated: true,
  }
  await writeFile(join(dir, key), JSON.stringify(result))
  const history = [{ runId: 'old', message: '帮我改简历', answer: '请核对工单数' }]
  const { notes } = await prepareMaterials(
    { history, attachments: [{ name: '匿名.pdf', dataBase64: 'YWJj' }] },
    'resume-police',
    root,
    join(root, 'runs', 'next', 'input'),
    new AbortController().signal,
  )
  assert.match(notes, /第1页（OCR）\n18 条测试用例/)
  assert.match(notes, /此页未识别到正文/)
  assert.match(notes, /只解析了前2页/)
  assert.match(pdfNote('匿名.pdf', result, 2), /已截断/)
})

test('网页快照和业务校验不能由模型的一句完成说明替代', async (t) => {
  const dir = await temporary(t)
  const registry = await loadSkillRegistry()
  await mkdir(join(dir, 'report-site'))
  await writeFile(join(dir, 'report-site/index.html'), 'other')
  await writeFile(join(dir, 'report.html'), 'reviewed')
  await assert.rejects(registry.get('career-guidance').hooks.verify(dir, dir, {}), /不一致/)
  await writeFile(join(dir, 'task-input.json'), JSON.stringify({ skill: 'course-development' }))
  await assert.rejects(registry.get('course-development').hooks.verify(dir, dir, { web: [{}] }), /缺少/)
})

test('同账号可在“只收到文件名”的成功回复后补回上次失败的原件，成功恢复或新上传后停止回填', async () => {
  const { attachmentRetry } = await import('../../web/server/lib/sandboxChat.ts')
  const scope = 'usr-' + 'a'.repeat(32) + '-'
  const session = 'web-' + 'f'.repeat(32) + '-' + 'abc'
  const skill = 'resume-police'
  const failed = {accountScope:scope,clientSessionId:session, skill, outcome:'error', attachments:['简历.pdf'], sandboxTaskId:'task-a'}
  const reply = {accountScope:scope,clientSessionId:session, skill, outcome:'success', sandboxTaskId:'task-b'}
  const match = (runs, message='继续') => attachmentRetry(runs, session, scope, message)
  assert.equal(match([failed,reply]),failed)
  assert.equal(match([failed,reply],'帮我写自我介绍'),undefined)
  assert.equal(match([failed],'不再使用上次的简历，重新开始'),undefined)
  assert.equal(match([failed,{...reply,recoveredAttachmentsFrom:'first'}]),undefined)
  assert.equal(match([failed,{...reply,attachmentFiles:[{name:'新材料.pdf'}]}]),undefined)
  assert.equal(match([{...failed,accountScope:'another-account'}]),undefined)
  assert.equal(match([{...failed,clientSessionId:session+'x'}]),undefined)
  assert.equal(match([{...failed,skill:'general'}],'诊断这份简历')?.skill,'general')
  assert.equal(match([failed,...Array(16).fill(reply)]),undefined)
})

test('失败轮只按原始智能体核对上传，不能作为历史父任务或跨会话复用', async t => {
  const { TaskStore } = await import('../src/task-store.ts')
  const { retryUploads } = await import('../../web/server/lib/sandboxChat.ts')
  const db = TaskStore.open(await temporary(t))
  t.after(() => db.close())
  const session = 'test-retry'
  const skill = 'resume-police'
  const ownerId = 'chat:' + createHash('sha256').update(session).digest('hex')
  const workerId = 'test'
  db.acquireLease({workerId,pid:process.pid})
  const submit = (requestId, attachments, previousTaskId) => db.submit({
    ownerId, requestId, skill, requestText:'看一下这份简历', attachments, previousTaskId,
  }).task
  function claim() { return db.claimNext({workerId,globalSlots:1,userSlots:1}) }
  const previous = submit('a', [{name:'别的材料.txt',dataBase64:'YQ=='}])
  db.finish({taskId:previous.id,attemptId:claim().attemptId,workerId,status:'succeeded'})
  const files = [{name:'简历.pdf',dataBase64:'JVBERi0='}]
  const failed = submit('b',files,previous.id)
  db.finish({taskId:failed.id,attemptId:claim().attemptId,workerId,status:'failed',error:'incomplete'})
  assert.throws(() => submit('c',[],failed.id),/无可用的上轮任务/)
  assert.throws(() => retryUploads(db,session,'general',failed.id),/归属/)
  assert.throws(() => retryUploads(db,'other',skill,failed.id),/归属/)
  assert.deepEqual(db.submittedAttachments('other',failed.id),[])
  assert.deepEqual(retryUploads(db,session,skill,failed.id),files)
  const cancelled = submit('d',files)
  claim()
  assert.equal(db.requestCancel(ownerId,cancelled.id).status,'cancel_requested')
  assert.deepEqual(retryUploads(db,session,skill,cancelled.id),files)
})

test('跨智能体只延续消息与原件，工作文件和查询记录只从相同智能体恢复', async t => {
  const root = await temporary(t)
  const history = []
  for (const [runId,skill] of [['own','course-development'],['other','general']]) {
    const dir = join(root,'runs',runId,'records')
    await mkdir(join(dir,'data','tq-'+runId),{recursive:true})
    await writeFile(join(dir,'course.json'),runId)
    await writeFile(join(dir,'data','tq-'+runId,'summary.md'),runId)
    history.push({runId,skill,message:'问题'+runId,answer:'回答'+runId})
  }
  const signal = new AbortController().signal
  const {notes,mounts} = await prepareMaterials({history},'course-development',root,join(root,'next'),signal)
  assert.match(notes,/回答other/)
  assert.match(notes,/问题own/)
  assert.equal(await readFile(join(mounts[0].hostPath,'course.json'),'utf8'),'own')
  assert.equal(await readFile(join(mounts[0].hostPath,'data/tq-own/summary.md'),'utf8'),'own')
  assert.doesNotMatch(notes,/tq-other/)
  const foreign = await prepareMaterials({history},'resume-police',root,join(root,'foreign'),signal)
  assert.equal(foreign.mounts.length,0)
  assert.match(foreign.notes,/回答other/)
})

test('网页只传同账号、同会话的最近 16 轮已成功任务编号', async () => {
  const {chatHistoryIds} = await import('../../web/server/lib/sandboxChat.ts')
  const scope = 'usr-'+'c'.repeat(32)+'-'
  const session = 'web-' + 'f'.repeat(32) + '-'+'a'
  const row = {accountScope:scope,clientSessionId:session,skill:'general',outcome:'success',sandboxTaskId:'task-0'}
  const history = Array.from({length:18},(_,i)=>({...row,skill:i%2?'general':'resume-police',sandboxTaskId:'task-'+i}))
  const excluded = [{...row,accountScope:undefined},{...row,accountScope:'other'},{...row,clientSessionId:session+'b'},{...row,outcome:'error'}]
  assert.deepEqual(chatHistoryIds([...history,...excluded],session,scope),history.slice(-16).map(r=>r.sandboxTaskId))
  assert.deepEqual(chatHistoryIds(history,session,'other'),[])
})

test('多选从上架技能组合方法，主智能体保留工具权限、扩展和交付约定', async () => {
  const { composeChatSkills } = await import('../src/skill-registry.ts')
  const registry = await loadSkillRegistry()
  const main = registry.get('resume-police')
  const selected = [main.id,...registry.listed().map(s=>s.id).filter(id=>id!==main.id)]
  const merged = composeChatSkills(registry,main,selected)
  assert.equal(merged.launch.assistants.length,selected.length-1)
  assert.equal(new Set(merged.launch.skills).size,merged.launch.skills.length)
  assert.ok(merged.launch.skills.length<=16)
  assert.ok(merged.launch.assistants.every(path=>merged.launch.skills.includes(path)))
  assert.equal(merged.launch.skills[0],main.launch.skills[0])
  assert.deepEqual(merged.launch.extensions,main.launch.extensions)
  assert.deepEqual(merged.capabilities,main.capabilities)
  assert.equal(merged.hooks,main.hooks)
  assert.equal(merged.deliveryRequired,false)
  assert.equal(composeChatSkills(registry,main),main)
  assert.equal(main.launch.assistants,undefined)
  for (const other of ['general','industry-education-policy','unknown',main.id]) {
    assert.throws(()=>composeChatSkills(registry,main,[main.id,other]),/智能体/)
  }
  assert.throws(()=>composeChatSkills(registry,main,['ai-interview',main.id]),/组合/)
})

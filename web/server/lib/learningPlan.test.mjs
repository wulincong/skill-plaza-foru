import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { courseCatalog, learningPageCheck, learningReply } from './learningPlan.ts'
import { skillDir } from './skills.ts'
import { publishDelivery } from './delivery.ts'

const item = { id:'2084547103303217153',courseName:'大数据行业案例实训',countPeriod:5,
  courseType:'NORMAL',isFree:0,coursePrice:99999,resourceUrl:'private.pdf' }
const page = (list, pageCurrent=1, totalCount=list.length) =>
  Response.json({code:200,data:{list,totalCount,pageCurrent,totalPage:0}})

test('catalog paginates by total, minimizes metadata and preserves long IDs', async () => {
  const result = await courseCatalog(async (url, init) => {
    assert.equal(new URL(url).host, 'class.foru-ai.com')
    const query = JSON.parse(init.body)
    assert.equal(query.extRes, false)
    return query.pageCurrent === 1 ? page([item,{...item,id:'2',courseType:'LINK'}],1,5)
      : page([{...item,id:'3',courseName:'软件测试技术',isFree:1},{...item,id:'4',courseName:'测试111'},{...item,id:'5',countPeriod:0}],2,5)
  })
  assert.equal(result.status, 'ok')
  assert.deepEqual(result.courses.map(c=>[c.id,c.access]), [[item.id,'待开放'],['3','免费']])
  assert.doesNotMatch(JSON.stringify(result), /private|resourceUrl/)
})

test('inconsistent, truncated or invalid catalogs cannot be passed off as empty', async () => {
  for (const request of [
    async()=>{throw Error('network')}, async()=>page([item,item]), async()=>page([{...item,id:Number(item.id)}]),
    async()=>page([],1,10), async()=>page([item],1,2), async()=>new Response(null,{status:403}),
  ]) assert.deepEqual(await courseCatalog(request), {status:'unavailable',courses:[]})
  assert.deepEqual(await courseCatalog(async()=>page([])), {status:'ok',courses:[]})
})

test('only the trusted render can be published, even if the workspace catalog is changed', async t => {
  const work = mkdtempSync(join(tmpdir(),'learning-'))
  t.after(()=>rmSync(work,{force:true,recursive:true}))
  const root = skillDir('student-learning')
  const plan = JSON.parse(readFileSync(join(root,'references/plan-format.md'),'utf8').split('```json')[1].split('```')[0])
  const request = {catalog:await courseCatalog(async()=>page([item]))}
  writeFileSync(join(work,'learning-plan.json'),JSON.stringify(plan))
  writeFileSync(join(work,'.learning-request.json'),JSON.stringify(request))
  const manifest = JSON.parse(execFileSync('python3',[join(root,'scripts/build.py'),'learning-plan.json'],{cwd:work}))
  const site = join(work,manifest.web[0].directory)
  const publish = () => publishDelivery(work,manifest,join(work,'store'),'http://localhost',learningPageCheck(work,manifest,request))
  assert.equal(publish().webLinks.length,1)
  assert.throws(()=>learningPageCheck(work,{...manifest,files:[{path:'private.pdf'}]},request), /不能附带/)
  assert.throws(()=>learningPageCheck(work,manifest,{catalog:{status:'ok',courses:[]}}), /核验/)
  writeFileSync(join(site,'private.pdf'),'private')
  assert.throws(publish,/不一致/)
  rmSync(join(site,'private.pdf'))
  writeFileSync(join(site,'index.html'),'<a href="private.pdf">下载</a>')
  assert.throws(publish,/不一致/)
})

test('chat text cannot publish material URLs', () => {
  for (const text of ['[下载](/file)','https://example.org/item','/api/learning-materials/link','课程.pdf下载'])
    assert.ok(!learningReply(text).includes(text))
  assert.equal(learningReply('先练习数据清洗。'),'先练习数据清洗。')
})

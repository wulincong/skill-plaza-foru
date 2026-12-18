import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { createKnowledgeService, openKnowledgeRelay, handleLearningMaterial } from './weknora.ts'

const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)))
test('limited relay rejects unknown routes, cross-library requests and invalid IDs without exposing keys', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'weknora-'))
  t.after(() => rmSync(dir, {recursive:true,force:true}))
  let calls = 0
  const service = createKnowledgeService({ key:'hidden-key', kbIds:['kb'], storeDir:dir, publicBase:'http://example.test',
    execute:async () => { calls++; return {status:'empty',items:[]} } })
  const relay = await openKnowledgeRelay(undefined, service)
  t.after(() => relay.close())
  assert.equal((await fetch(relay.url + '/other', {method:'POST',body:'{}'})).status,404)
  for (const body of [{operation:'search',kb:'other',query:'x'},{operation:'chunks',kb:'kb',document:'../secret'}, {operation:'documents',kb:'kb',page:0}]) {
    const r=await fetch(relay.url,{method:'POST',body:JSON.stringify(body)})
    assert.equal(r.ok,false)
    assert.equal((await r.text()).includes('hidden-key'),false)
  }
  assert.equal(calls,0)
  const r=await fetch(relay.url,{method:'POST',body:JSON.stringify({operation:'search',kb:'kb',query:'topic'})})
  assert.equal((await r.json()).status,'empty')
  assert.equal(calls,1)
})

test('documents never mint public links, and retired routes always return 410', async t => {
  const service = createKnowledgeService({key:'hidden-key',kbIds:['kb'],
    execute:async()=>({status:'ok',items:[{id:'doc',knowledge_base_id:'kb',tag_id:'course',title:'课程.docx'}]})})
  const result = await service.execute({operation:'documents',kb:'kb',tag:'course'})
  assert.doesNotMatch(JSON.stringify(result), /preview_url|download_url|hidden-key/)
  const server=createServer((req,res)=>{if(!handleLearningMaterial(req,res))res.writeHead(404).end()})
  const base=await listen(server)
  t.after(()=>{server.close();server.closeAllConnections()})
  for (const method of ['GET','HEAD','POST']) for (const path of ['preview','download']) {
    const response=await fetch(base+'/api/learning-materials/'+'a'.repeat(48)+'/'+path,{method})
    assert.equal(response.status,410)
    assert.equal(response.headers.get('cache-control'),'no-store')
    assert.equal(response.headers.get('content-disposition'),null)
  }
  assert.equal((await fetch(base+'/other')).status,404)
  assert.throws(()=>createKnowledgeService({key:'',kbIds:['kb']}),/配置/)
})

test('wrong-library upstream rows never receive document grants; service errors are sanitized', async t=>{
  const dir=mkdtempSync(join(tmpdir(),'scope-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const common={key:'secret',kbIds:['kb'],storeDir:dir,publicBase:'http://example.test'}
  const service=createKnowledgeService({...common,execute:async()=>({status:'ok',items:[{id:'doc',knowledge_base_id:'other'}]})})
  await assert.rejects(()=>service.execute({operation:'documents',kb:'kb'}),/范围/)
  const broken=createKnowledgeService({...common,execute:async()=>{throw new Error('secret')}})
  const relay=await openKnowledgeRelay(undefined,broken);t.after(()=>relay.close())
  const response=await fetch(relay.url,{method:'POST',body:JSON.stringify({operation:'tags',kb:'kb'})})
  assert.equal(response.status,502)
  assert.equal((await response.text()).includes('secret'),false)
})

test('learning tool hook prevents rebuilding receipts and writing into skill installation',async()=>{
  const {blockedLearningCall}=await import('../../../.agents/skills/weknora-retrieval/scripts/pi-tools.mjs')
  assert.ok(blockedLearningCall({toolName:'write',input:{path:'/repo/.agents/skills/student-learning/.weknora-evidence.jsonl'}},'/tmp/work'))
  assert.ok(blockedLearningCall({toolName:'write',input:{path:'.weknora-evidence.jsonl'}},'/tmp/work'))
  assert.ok(blockedLearningCall({toolName:'bash',input:{command:'echo fake > .weknora-evidence.jsonl'}},'/tmp/work'))
  assert.equal(blockedLearningCall({toolName:'write',input:{path:'learning-plan.json'}},'/tmp/work'),undefined)
  assert.equal(blockedLearningCall({toolName:'bash',input:{command:'python3 /repo/.agents/skills/student-learning/scripts/build.py /tmp/work/learning-plan.json'}},'/tmp/work'),undefined)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {lookupCourseEvidence} from './course-evidence.mjs'
const input={scope:'profession',orgId:'827029672633041738',professions:[{professionId:'1709',professionName:'现代纺织技术'}]}
const resolution=[{id:'professions',rows:[{id:'1709',name:'现代纺织技术',schoolType:'VOCATIONAL_TECHNICAL_COLLEGE'}]},{id:'roles',rows:[{professionId:'1709',id:'1459',name:'纺织机械'}]},{id:'industries',rows:[{professionId:'1709',id:'17194',name:'纺织'}]}]
test('bounded SQL and original excerpts remain separate from simulated curriculum; privacy and provenance retained',async t=>{
 const workspace=await mkdtemp(join(tmpdir(),'course-evidence-'));t.after(()=>rm(workspace,{recursive:true,force:true}));let calls=0
 const adapter={async run(jobs,options){calls++;assert.equal(options.consistent,true);assert(jobs.every(j=>j.sql.startsWith('SELECT ')));assert(jobs.every(j=>/LIMIT \d+$/.test(j.sql)));if(calls===1)return {logs:resolution,dataReadAt:'time1'};assert(jobs.find(j=>j.id==='jd:1709').sql.includes("publish_state='PUBLISHING'"));return {logs:[{id:'tasks:17194',rows:[{jobName:'设备维护',typicalTaskExcerpt:'设备点检',skillDemandExcerpt:'维护规范',evidenceIds:[]}]},{id:'jd:1709',rows:[{positionId:'999',description:'设备点检，联系13812345678 邮箱abc@example.com'}]}],dataReadAt:'time2'}}}
 const e=await lookupCourseEvidence(input,workspace,{adapter});assert.equal(calls,2);assert.equal(e.samples.length,1);assert(!e.samples[0].description.includes('13812345678'));assert(!e.samples[0].description.includes('abc@example.com'));assert.match(e.contentHash,/^[a-f0-9]{64}$/);assert.equal(JSON.parse(await readFile(join(workspace,'course-evidence.json'),'utf8')).contentHash,e.contentHash)
})
test('ID/name mismatch stops before reading other industries or model generation',async()=>{
 let calls=0;const adapter={async run(){calls++;return {logs:resolution,dataReadAt:'now'}}};await assert.rejects(lookupCourseEvidence({...input,professions:[{professionId:'1709',professionName:'其他专业'}]},'/unused',{adapter}),/PROFESSION_ID_NAME_MISMATCH/);assert.equal(calls,1)
})
test('database failure never turns into an empty successful evidence package',async()=>{
 await assert.rejects(lookupCourseEvidence(input,'/unused',{adapter:{async run(){return {error:{code:'DATABASE_ERROR'}}}}}),/COURSE_EVIDENCE_FAILED/)
 let calls=0;await assert.rejects(lookupCourseEvidence({...input,professions:[{professionId:"1 OR 1=1",professionName:'x'}]},'/unused',{adapter:{async run(){calls++;return {}}}}),/INVALID_PROFESSION/);assert.equal(calls,0)
})

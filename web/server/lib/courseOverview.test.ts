import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {parseCourseInput,compileCourseOverview} from './courseOverviewResult.ts'
import {createCourseOverviewTasks,courseTaskPath} from './courseOverviewTasks.ts'
function draft(){
 const courses=Array.from({length:12},(_,i)=>({name:'课程'+i,category:i<4?'basic':i<8?'core':'practice',hours:32,credits:2,description:'模拟课程'+i,teachingObjectives:'教学目标'+i,teacher:'专业教研室',assessment:'平时40% + 期末60%',objectives:{knowledge:['知识'],skills:['操作'],quality:['规范']}}))
 const jobs=Array.from({length:6},(_,i)=>({name:'岗位'+i,category:'核心岗位',type:'技术类',skills:['技能']}))
 const abilities=Array.from({length:18},(_,i)=>({jobIndex:Math.floor(i/3),name:'能力'+i}))
 const points=Array.from({length:60},(_,i)=>({name:'知识点'+i,description:'内容'+i,category:'core',courseIndex:Math.floor(i/5),domainIndex:(i%12)%8,domainName:'域'+((i%12)%8),unitIndex:i%12,unitName:'单元'+(i%12),abilityIndexes:[i%18]}))
 return {courses,jobs,abilities,points}
}
const input={scope:'profession',orgId:'827029672633041738',professionId:1709,professionName:' 现代纺织技术 ',majorId:1721}
test('input preserves bigint strings, normalizes member name, rejects unsafe or ambiguous scope',()=>{
 assert.equal(parseCourseInput({professionId:1709,professionName:'现代纺织技术'}).scope,'profession');assert.equal(parseCourseInput({professionGroupName:'群',professions:[{professionId:1709,professionName:'现代纺织技术'}]}).scope,'professionGroup');
 const p=parseCourseInput(input);assert.equal(p.orgId,input.orgId);assert.equal(p.professions[0].professionName,'现代纺织技术')
 for(const invalid of [{...input,orgId:827029672633041738},{...input,scope:'unknown'},{...input,industryChainId:42}])assert.throws(()=>parseCourseInput(invalid))
 assert.throws(()=>parseCourseInput({scope:'professionGroup',orgId:'1',professionGroupId:'5',professionGroupName:'群',professions:[{professionId:1,professionName:'甲'},{professionId:1,professionName:'乙'}]}))
})
test('eight-field result satisfies all cross-block invariants and derives numeric coverage',()=>{
 const r=compileCourseOverview(draft(),'seed');assert.deepEqual(Object.keys(r),['courses','points','mappings','jobs','abilities','standards','introductions','planning'])
 for(const c of r.courses){const ps=r.points.filter(p=>p.relatedCourses.includes(c.id));assert.equal(c.knowledgePoints,ps.length);const covered=ps.filter(p=>r.mappings.some(m=>m.courseId===c.id&&m.pointId===p.id&&m.status==='confirmed')).length;assert.equal(c.matchRate,Math.round(covered/ps.length*100));assert.match(r.standards[c.id],/课程简介：.*\n教学目标：.*\n授课教师：.*\n考核方式：/);assert.equal(r.planning[c.id].reviewed,false)}
 assert(r.courses.some(c=>c.matchRate<70));assert(r.courses.some(c=>c.matchRate>=90))
 for(const m of r.mappings){const p=r.points.find(p=>p.id===m.pointId)!,a=r.abilities.find(a=>a.id===m.abilityId)!;assert(p.relatedCourses.includes(m.courseId));assert(p.relatedJobs.includes(a.jobId));assert(a.requirements.includes(p.name));assert(r.jobs.some(j=>j.id===a.jobId));}
 for(const p of r.points)assert.equal(p.covered,r.mappings.some(m=>m.pointId===p.id&&m.status==='confirmed'))
 for(const record of [r.standards,r.introductions,r.planning])assert.deepEqual(Object.keys(record).sort(),r.courses.map(c=>c.id).sort())
 assert.deepEqual(compileCourseOverview(draft(),'seed'),r)
})
test('rejects semantic-reference shape corruption instead of silently replacing content',()=>{
 const d=draft();d.points[0].abilityIndexes=[99];assert.throws(()=>compileCourseOverview(d,'x'),/abilityIndex/)
 const u=draft();u.points[12].domainIndex=7;assert.throws(()=>compileCourseOverview(u,'x'),/domain identity|unit identity/)
 const c=draft();c.courses[0].hours=80;assert.throws(()=>compileCourseOverview(c,'x'),/hours/)
 const a=draft();a.abilities[0].jobIndex=1;assert.throws(()=>compileCourseOverview(a,'x'),/abilities per job/)
})
test('durable HTTP tasks enforce auth, caller isolation, idempotency and eight-field retrieval',async t=>{
 const root=await mkdtemp(join(tmpdir(),'course-task-test-'));t.after(()=>rm(root,{recursive:true,force:true}))
 const old=process.env.COURSE_BUILDING_API_KEYS;process.env.COURSE_BUILDING_API_KEYS=JSON.stringify({one:'a'.repeat(24),two:'b'.repeat(24)});t.after(()=>{if(old===undefined)delete process.env.COURSE_BUILDING_API_KEYS;else process.env.COURSE_BUILDING_API_KEYS=old})
 let runs=0
 const send=(res:any,status:number,body:unknown)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body))}
 const handler=createCourseOverviewTasks(join(root,'tasks.sqlite'),async()=>{runs++;return {result:compileCourseOverview(draft(),'test'),lookup:{simulated:true}}},async(req,limit)=>{const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>limit)throw Error('too large');chunks.push(chunk)}return Buffer.concat(chunks)},send)
 const server=createServer((req,res)=>void handler(req,res,(req.url||'').split('?')[0]));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close())
 const base='http://127.0.0.1:'+(server.address() as any).port+courseTaskPath
 const headers={Authorization:'Bearer '+'a'.repeat(24),'Content-Type':'application/json','Idempotency-Key':'same'}
 assert.equal((await fetch(base)).status,401)
 const first=await fetch(base,{method:'POST',headers,body:JSON.stringify(input)});assert.equal(first.status,202);const task=await first.json()
 const same=await fetch(base,{method:'POST',headers,body:JSON.stringify(input)});assert.equal((await same.json()).taskId,task.taskId)
 assert.equal((await fetch(base,{method:'POST',headers,body:JSON.stringify({...input,professionId:1712})})).status,409)
 assert.equal((await fetch(base+'/'+task.taskId,{headers:{Authorization:'Bearer '+'b'.repeat(24)}})).status,404)
 let result:Response|undefined;for(let i=0;i<20;i++){result=await fetch(base+'/'+task.taskId+'/result',{headers});if(result.status===200)break;await new Promise(r=>setTimeout(r,10))}
 assert.equal(result!.status,200);assert.equal(Object.keys(await result!.json()).length,8);assert.equal(runs,1)
 assert.equal((await fetch(base,{method:'POST',headers,body:JSON.stringify({scope:'bad'})})).status,400)
})

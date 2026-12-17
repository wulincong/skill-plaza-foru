// Trusted, bounded, read-only evidence entry; the model cannot supply SQL.
import {createHash} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {context} from './service.mjs'
import {sqlString} from './core.mjs'
const hash=value=>createHash('sha256').update(value).digest('hex')
const redact=value=>String(value??'').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[邮箱已脱敏]').replace(/(?:\+?86[- ]?)?1[3-9]\d{9}/g,'[电话已脱敏]').replace(/https?:\/\/[^\s<>"']+/g,'[链接已省略]')
export async function lookupCourseEvidence(input,workspace,options={}) {
  const ids=input.professions.map(p=>p.professionId)
  if(!ids.length||ids.length>12||ids.some(id=>!/^\d{1,40}$/.test(id)))throw Error('INVALID_PROFESSION')
  const ctx=options.adapter ? null : await context()
  const adapter=options.adapter??ctx.adapter
  const deadlineAt=Date.now()+120000, queryLogs=[]
  const run=async jobs=>{
    const execute=async ({onSpawn}={})=>adapter.run(jobs,{deadlineAt,timeoutMs:30000,consistent:true,onSpawn})
    const result=ctx ? await ctx.state.lock(`heavy:${ctx.sourceKey}`,deadlineAt,execute) : await execute()
    if(result.error)throw Object.assign(Error('COURSE_EVIDENCE_FAILED'),{code:result.error.code})
    queryLogs.push(...result.logs.map(log=>({id:log.id,sql:log.sql,completed:log.completed,rowCount:log.rows.length,sourceStartedAt:log.sourceStartedAt})))
    return result
  }
  const key=ids.map(sqlString).join(',')
  const resolution=await run([
    {id:'professions',sql:`SELECT JSON_OBJECT('row',JSON_OBJECT('id',CAST(id AS CHAR),'name',TRIM(name),'schoolType',school_type)) FROM c_professional_library WHERE deleted=0 AND id IN (${key}) LIMIT 12`},
    {id:'roles',sql:`SELECT JSON_OBJECT('row',JSON_OBJECT('professionId',CAST(r.professional_id AS CHAR),'id',CAST(t.id AS CHAR),'name',t.name)) FROM c_professional_position_relation r JOIN c_position_type t ON t.id=r.position_type_id WHERE r.status=1 AND r.professional_id IN (${key}) GROUP BY r.professional_id,t.id,t.name ORDER BY r.professional_id,t.id LIMIT 481`},
    // c_industry_major supplies only taxonomy links; never copy another institution's course settings.
    {id:'industries',sql:`SELECT JSON_OBJECT('row',JSON_OBJECT('professionId',CAST(m.profession_id AS CHAR),'id',CAST(i.id AS CHAR),'name',i.name)) FROM c_industry_major m JOIN c_industry_chain_info i ON i.id=m.industry_chain_id WHERE m.deleted=0 AND m.profession_id IN (${key}) GROUP BY m.profession_id,i.id,i.name ORDER BY m.profession_id,i.id LIMIT 145`},
  ])
  const rows=(r,id)=>r.logs.find(l=>l.id===id)?.rows??[]
  const professions=rows(resolution,'professions'),roles=rows(resolution,'roles'),industries=rows(resolution,'industries')
  for(const member of input.professions){const match=professions.find(p=>p.id===member.professionId);if(!match||match.name!==member.professionName.trim())throw Error('PROFESSION_ID_NAME_MISMATCH');if(!industries.some(i=>i.professionId===member.professionId))throw Error('PROFESSION_INDUSTRY_NOT_FOUND');if(!roles.some(i=>i.professionId===member.professionId))throw Error('PROFESSION_ROLES_NOT_FOUND')}
  const chains=[...new Set(industries.map(i=>i.id))];if(chains.length>12)throw Error('INDUSTRY_SCOPE_TOO_BROAD')
  const jobs=[]
  for(const chain of chains){if(!/^\d+$/.test(chain))throw Error('INVALID_INDUSTRY');jobs.push({id:'tasks:'+chain,sql:`SELECT JSON_OBJECT('row',JSON_OBJECT('id',CAST(t.id AS CHAR),'nodeId',CAST(n.id AS CHAR),'industryId',CAST(n.industry_chain_id AS CHAR),'jobName',n.position_name,'typicalTaskExcerpt',LEFT(t.typical_task,2200),'skillDemandExcerpt',LEFT(t.skill_demand,2200),'evidenceIds',IF(JSON_VALID(t.typical_task),JSON_EXTRACT(t.typical_task,'$[0].evidenceIds'),JSON_ARRAY()),'updatedAt',CAST(t.update_time AS CHAR))) FROM c_industry_chain_position n JOIN c_industry_chain_position_typical_task t ON t.industry_chain_position_id=n.id AND t.deleted=0 WHERE n.deleted=0 AND n.industry_chain_position_type='POSITION' AND n.industry_chain_id=${sqlString(chain)} ORDER BY n.id,t.id LIMIT ${Math.max(2,Math.floor(24/chains.length))}`})}
  // Fair per-member samples, constrained by its industry AND its linked role types.
  for(const member of input.professions){const rs=roles.filter(r=>r.professionId===member.professionId).map(r=>r.id);if(rs.length>40)throw Error('PROFESSION_ROLES_TOO_BROAD');const cs=industries.filter(i=>i.professionId===member.professionId).map(i=>sqlString(i.id)).join(',');const predicate=rs.map(id=>`FIND_IN_SET(${sqlString(id)},p.position_type)>0`).join(' OR ');jobs.push({id:'jd:'+member.professionId,sql:`SELECT JSON_OBJECT('row',JSON_OBJECT('professionId',${sqlString(member.professionId)},'positionId',CAST(p.id AS CHAR),'name',p.name,'description',LEFT(p.description,2200))) FROM (SELECT DISTINCT position_id FROM c_position_chain WHERE deleted=0 AND industry_chain_id IN (${cs})) refs JOIN c_company_position p ON p.id=refs.position_id WHERE p.deleted=0 AND p.publish_state='PUBLISHING' AND (${predicate}) AND NULLIF(TRIM(p.description),'') IS NOT NULL ORDER BY p.id DESC LIMIT 4`})}
  const details=await run(jobs)
  const tasks=details.logs.filter(l=>l.id.startsWith('tasks:')).flatMap(l=>l.rows).map(r=>({...r,typicalTaskExcerpt:redact(r.typicalTaskExcerpt),skillDemandExcerpt:redact(r.skillDemandExcerpt)}))
  let samples=details.logs.filter(l=>l.id.startsWith('jd:')).flatMap(l=>l.rows).map(r=>({...r,description:redact(r.description),excerptHash:hash(redact(r.description))}))
  const linkedIds=[...new Set(tasks.flatMap(t=>Array.isArray(t.evidenceIds)?t.evidenceIds:[]).filter(id=>typeof id==='string'&&/^\d{1,40}$/.test(id)))].slice(0,24)
  if(linkedIds.length){
    const linked=await run([{id:'linked-jd',sql:`SELECT JSON_OBJECT('row',JSON_OBJECT('positionId',CAST(p.id AS CHAR),'name',p.name,'publishState',p.publish_state,'description',LEFT(p.description,2200))) FROM c_company_position p WHERE p.deleted=0 AND p.id IN (${linkedIds.map(sqlString).join(',')}) AND NULLIF(TRIM(p.description),'') IS NOT NULL ORDER BY p.id LIMIT 12`}])
    const present=new Set(samples.map(r=>r.positionId))
    samples.push(...rows(linked,'linked-jd').filter(r=>!present.has(r.positionId)).map(r=>({...r,source:'stored-task-citation-not-current-recruitment-statistic',description:redact(r.description),excerptHash:hash(redact(r.description))})))
  }
  if(!tasks.length&&!samples.length)throw Error('NO_COURSE_EVIDENCE')
  const evidence={professions,roles,industries,tasks,samples,dataReadAt:details.dataReadAt,taxonomyReadAt:resolution.dataReadAt,mode:'database-evidence-with-simulated-curriculum',limitations:['产业典型任务是目录材料，未经逐条核验不视为招聘原文','JD为有限抽样，不代表市场总体；目录任务引用的JD可能是历史记录，publishState须保留','未读取本校课程标准或专业教学标准，课程内容为模拟建议','群模式为共享及代表方向概览，不覆盖各专业完整课程体系','岗位需求量、企业数、匹配分、增长率和课程confirmed梯度为演示值；非真实诊断']}
  const contentHash=hash(JSON.stringify(evidence))
  await mkdir(workspace,{recursive:true})
  await writeFile(join(workspace,'course-query-evidence.json'),JSON.stringify({queries:queryLogs,contentHash},null,2),{mode:0o600})
  await writeFile(join(workspace,'course-evidence.json'),JSON.stringify({...evidence,contentHash},null,2),{mode:0o600})
  return {...evidence,contentHash}
}

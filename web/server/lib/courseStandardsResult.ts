import {randomUUID} from 'node:crypto'
import {need} from './courseOverviewResult.ts'
export const standardsInstructions = `只输出JSON对象，顶层仅standards数组，按给定courses顺序为每门课各生成一条，不新增/改名/丢失课程。
每条仅courseId、standardStatus、metadata、draft。metadata仅code、semester、nature、description、teacher、assessment、prerequisites、mapCategory。semester为1..8整数；nature为通识/专业/实践；mapCategory为basic/core/ai/extension（practice必须extension）。description为2至4句。code由程序生成，可填临时代码。prerequisites只引用提供的课程ID，不自引用无环且前序学期不晚于当前。
standardStatus为validated/draft/review/missing，状态仅模拟，建议60%validated、20%draft、10%review、missing不超过10%；小样本可以没有missing，missing仍保留courseId与metadata，可省略draft。
draft仅goals、content、implementation、resources、methods、ethics、assessment、lessons、attachments、instructions、updatedAt。goals仅knowledge/ability/quality三个换行分隔字符串，分别3..4、2..3、2..3条。content换行分项目，1到课程hours行。implementation/resources/methods/ethics非空，写建议条件不编造本校设施或已核标准。
assessment数组每项仅name/weight/final，名称非空，0<weight<100，总和100，有平时项和至少一个期末项；metadata.assessment必须与其平时/期末权重一致。lessons可为空；若填，每项仅week/project/hours/content/method/homework/remark，week从1连续，hours正整数，总和必须等于课程hours，project对应content中项目。attachments固定[]，instructions可空，updatedAt由程序设置可填空。内容依据已有课程知识点和岗位能力，不编造出处。`
const keys=(v:any,allowed:string[],required=allowed)=>{need(v&&typeof v==='object'&&!Array.isArray(v),'object');need(Object.keys(v).every(k=>allowed.includes(k))&&required.every(k=>Object.hasOwn(v,k)),'unexpected/missing fields')}
const text=(v:any,name:string,empty=false)=>{need(typeof v==='string'&&v.length<=12000&&(empty||v.trim().length>0),name);return v.trim()}
const lines=(v:any,name:string,min:number,max:number)=>{const str=text(v,name),ls=str.split(/\r?\n/);need(ls.every(l=>l.trim())&&ls.length>=min&&ls.length<=max,name);return str}
export function compileCourseStandards(raw:any,courses:any[],now=new Date(),namespace:string=randomUUID()){
 keys(raw,['standards']);need(Array.isArray(raw.standards)&&raw.standards.length===courses.length,'course count')
 const courseMap=new Map(courses.map(c=>[c.id,c])),seen=new Set<string>(),edges=new Map<string,string[]>(),semesters=new Map<string,number>()
 const result=raw.standards.map((s:any)=>{
  keys(s,['courseId','standardStatus','metadata','draft'],['courseId','standardStatus','metadata']);need(typeof s.courseId==='string'&&courseMap.has(s.courseId)&&!seen.has(s.courseId),'courseId');seen.add(s.courseId);const c=courseMap.get(s.courseId)!
  need(['validated','draft','review','missing'].includes(s.standardStatus),'standardStatus');const m=s.metadata
  keys(m,['code','semester','nature','description','teacher','assessment','prerequisites','mapCategory']);need(Number.isInteger(m.semester)&&m.semester>=1&&m.semester<=8,'semester');need(['通识','专业','实践'].includes(m.nature),'nature');need(['basic','core','ai','extension'].includes(m.mapCategory),'mapCategory');need(m.mapCategory===(c.category==='practice'?'extension':c.category),'mapCategory inconsistent')
  need(Array.isArray(m.prerequisites)&&new Set(m.prerequisites).size===m.prerequisites.length&&m.prerequisites.every((id:any)=>typeof id==='string'&&courseMap.has(id)&&id!==c.id),'prerequisites');edges.set(c.id,m.prerequisites);semesters.set(c.id,m.semester)
  const description=text(m.description,'description');const sentences=description.split(/[。！？.!?]+/).filter(x=>x.trim());need(sentences.length>=2&&sentences.length<=4,'description sentences')
  const metadata={code:`KC-${namespace}-${courses.findIndex(x=>x.id===c.id)+1}`,semester:m.semester,nature:m.nature,description,teacher:text(m.teacher,'teacher'),assessment:text(m.assessment,'assessment summary'),prerequisites:m.prerequisites,mapCategory:m.mapCategory}
  if(s.standardStatus==='missing'){need(s.draft===undefined,'missing draft must be omitted');return {courseId:c.id,standardStatus:s.standardStatus,metadata}}
  const d=s.draft;keys(d,['goals','content','implementation','resources','methods','ethics','assessment','lessons','attachments','instructions','updatedAt']);keys(d.goals,['knowledge','ability','quality'])
  const goals={knowledge:lines(d.goals.knowledge,'knowledge goals',3,4),ability:lines(d.goals.ability,'ability goals',2,3),quality:lines(d.goals.quality,'quality goals',2,3)}
  const content=lines(d.content,'content',1,c.hours),projects=content.split(/\r?\n/).map(x=>x.trim())
  need(Array.isArray(d.assessment)&&d.assessment.length>=2&&d.assessment.length<=20,'assessment')
  const assessment=d.assessment.map((a:any)=>{keys(a,['name','weight','final']);need(typeof a.weight==='number'&&Number.isFinite(a.weight)&&a.weight>0&&a.weight<100&&typeof a.final==='boolean','assessment weight/final');return {name:text(a.name,'assessment name'),weight:a.weight,final:a.final}})
  need(Math.abs(assessment.reduce((n:number,a:any)=>n+a.weight,0)-100)<1e-8,'assessment total');need(assessment.some((a:any)=>a.final)&&assessment.some((a:any)=>!a.final),'assessment final split')
  const finalWeight=assessment.filter((a:any)=>a.final).reduce((n:number,a:any)=>n+a.weight,0);metadata.assessment=`平时${Number((100-finalWeight).toFixed(6))}% + 期末${Number(finalWeight.toFixed(6))}%`
  need(Array.isArray(d.lessons)&&d.lessons.length<=c.hours,'lessons');const lessons=d.lessons.map((l:any,i:number)=>{keys(l,['week','project','hours','content','method','homework','remark']);need(l.week===i+1&&Number.isInteger(l.hours)&&l.hours>0,'lesson week/hours');const project=text(l.project,'lesson project');need(projects.includes(project),'lesson project not in content');return {week:l.week,project,hours:l.hours,content:text(l.content,'lesson content'),method:text(l.method,'lesson method'),homework:text(l.homework,'homework'),remark:text(l.remark,'remark',true)}});if(lessons.length)need(lessons.reduce((n:number,l:any)=>n+l.hours,0)===c.hours,'lesson hours total')
  need(Array.isArray(d.attachments)&&d.attachments.length===0,'attachments')
  const updatedAt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'medium'}).format(now)
  return {courseId:c.id,standardStatus:s.standardStatus,metadata,draft:{goals,content,implementation:text(d.implementation,'implementation'),resources:text(d.resources,'resources'),methods:text(d.methods,'methods'),ethics:text(d.ethics,'ethics'),assessment,lessons,attachments:[],instructions:text(d.instructions,'instructions',true),updatedAt}}
 })
 need(result.filter((s:any)=>s.standardStatus==='missing').length<=Math.floor(courses.length*.1),'too many missing')
 const visiting=new Set<string>(),done=new Set<string>();const visit=(id:string)=>{need(!visiting.has(id),'prerequisite cycle');if(done.has(id))return;visiting.add(id);for(const p of edges.get(id)??[]){need(semesters.get(p)!<=semesters.get(id)!,'prerequisite semester');visit(p)}visiting.delete(id);done.add(id)};for(const c of courses)visit(c.id)
 return {standards:courses.map(c=>result.find((s:any)=>s.courseId===c.id)!)}
}

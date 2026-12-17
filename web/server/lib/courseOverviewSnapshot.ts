import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import type {CourseInput} from './courseOverviewResult.ts'
export function resolveOverviewSnapshot(file:string,input:CourseInput,client:string){
 if(!existsSync(file))throw Error('OVERVIEW_REQUIRED')
 const key=(value:any)=>JSON.stringify({scope:value.scope,professions:[...value.professions].map(p=>({id:p.professionId,name:p.professionName})).sort((a,b)=>a.id.localeCompare(b.id)),...(value.scope==='professionGroup'?{group:value.professionGroupName}:{})})
 const db=new DatabaseSync(file,{readOnly:true})
 try{
  // Iteration avoids a LIMIT that could hide the newest matching scope behind unrelated tasks.
  for(const row of db.prepare("SELECT id,input,result,lookup FROM tasks WHERE client=? AND status='succeeded' ORDER BY rowid DESC").iterate(client) as any){
   const source=JSON.parse(row.input)
   if(key(source)!==key(input))continue
   if(input.orgId!==undefined&&input.orgId!==source.orgId)continue
   if(input.professionGroupId!==undefined&&input.professionGroupId!==source.professionGroupId)continue
   const result=JSON.parse(row.result)
   if(!Array.isArray(result.courses)||!result.courses.length)throw Error('INVALID_OVERVIEW_SOURCE')
   return {taskId:row.id,contentHash:createHash('sha256').update(row.result).digest('hex'),result,lookup:JSON.parse(row.lookup||'{}')}
  }
 }finally{db.close()}
 throw Error('OVERVIEW_REQUIRED')
}

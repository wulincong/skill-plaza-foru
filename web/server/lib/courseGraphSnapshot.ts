import {DatabaseSync} from 'node:sqlite'
import {existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {validateCoursePackage} from './coursePackageResult.ts'
import type {parseCourseGraphInput} from './courseGraphResult.ts'
export function resolveGraphSnapshot(file:string,input:ReturnType<typeof parseCourseGraphInput>,client:string){
 if(!existsSync(file))throw Error('COURSE_PACKAGE_REQUIRED');const db=new DatabaseSync(file,{readOnly:true})
 try{for(const row of db.prepare("SELECT id,input,result,lookup FROM tasks WHERE client=? AND status='succeeded' ORDER BY rowid DESC").iterate(client) as any){const scope=JSON.parse(row.input),members=scope.professions;if(!Array.isArray(members))continue
 if(input.professions){const key=(ps:any[])=>JSON.stringify(ps.map(p=>[p.professionId,p.professionName]).sort((a,b)=>a[0].localeCompare(b[0])));if(scope.scope!=='professionGroup'||scope.professionGroupName!==input.professionGroupName||key(members)!==key(input.professions))continue}else if(scope.scope!=='profession'||members.length!==1||members[0].professionId!==input.professionId||(input.professionName&&members[0].professionName!==input.professionName))continue
 // Explicit stored context must match; older minimal submissions have no org/major context.
 if(scope.orgId!==undefined&&scope.orgId!==input.orgId)continue;if(members[0].majorId!==undefined&&!input.professions&&members[0].majorId!==input.majorId)continue
 const result=JSON.parse(row.result),overviewSnapshot=scope.overviewSnapshot;try{validateCoursePackage(result,overviewSnapshot.result)}catch{continue}
 return {taskId:row.id,contentHash:createHash('sha256').update(row.result).digest('hex'),input:{scope:scope.scope,professions:scope.professions,professionGroupName:scope.professionGroupName},result,overviewSnapshot}
 }}finally{db.close()}throw Error('COURSE_PACKAGE_REQUIRED')
}

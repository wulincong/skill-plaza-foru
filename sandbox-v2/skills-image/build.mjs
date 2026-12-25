#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadImageLock, parseImageLock, verifyImage } from '../src/sandbox.ts'

const here = dirname(fileURLToPath(import.meta.url))
const sandbox = dirname(here)
const root = dirname(sandbox)
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const inspect = tag => JSON.parse(execFileSync('docker', ['image','inspect',tag], { encoding:'utf8' }))[0]
const forbidden = /(?:^|\/)(?:\.git|\.env(?:\..*)?|\.venv|__pycache__|node_modules|\.ssh|\.npmrc|id_rsa|id_ed25519|mp_config(?:\..*)?\.json|[^/]*\.(?:pem|key|p12|pfx|sqlite|db))(?:\/|$)/i
const common = ['scripts/talent-data', 'scripts/talent-data-query.mjs', 'scripts/mysql-config.mjs', 'scripts/mysql-client.mjs',
  'scripts/report-request.mjs', 'scripts/report_request.py', 'scripts/data', 'web/server/pi/reportWorkflowPolicy.mjs', 'web/server/pi/reportWorkflowContext.mjs']
const runtime = ['launch.mjs','context-policy.mjs','document-tools.mjs','provider-gateway.js','talent-query-gateway.mjs','talent-demand.mjs','talent-tools.mjs','shared-tools.mjs','sandbox-instructions.md','wechat-instructions.md']

export async function buildSkillsImage() {
  const base = await loadImageLock(join(sandbox,'wechat-image.lock.json'))
  const parent = inspect(base.tag)
  if (parent.Id !== base.id) throw Error('已安装的渲染父镜像与锁文件不一致')
  const from = new Map()
  function include(source, destination = source) {
    if (forbidden.test(source) || forbidden.test(destination)) return
    const path = resolve(root,source)
    if (!path.startsWith(root+sep) || realpathSync(path)!==path || !lstatSync(path).isFile()) throw Error('打包路径不属于普通仓库文件 '+source)
    if (isAbsolute(destination) || destination.split('/').some(p=>!p || p==='.' || p==='..')) throw Error('镜像资源路径无效 '+destination)
    from.set(destination, path)
  }
  function tracked(path) {
    const files=git('ls-files','-z','--',path).split('\0').filter(Boolean)
    if(!files.length)throw Error('技能或资源须先纳入 Git '+path)
    for(const file of files)include(file)
  }
  function corpus(path) {
    if (!path.startsWith('data/') || path.split('/').some(p=>!p||p==='..'||p==='.')) throw Error('未跟踪的语料目录必须是 data/ 下的指定路径')
    const folder=resolve(root,path)
    if (realpathSync(folder)!==folder) throw Error('语料目录含软链接')
    const walk=folderPath=>{
      for(const item of readdirSync(folderPath,{withFileTypes:true})){
        const absolute=join(folderPath,item.name), repoPath=relative(root,absolute)
        if(item.name.startsWith('.')||forbidden.test(repoPath))continue
        if(item.isSymbolicLink())throw Error('语料目录含软链接 '+repoPath)
        if(item.isDirectory())walk(absolute)
        else if(item.isFile() && /\.(?:csv|txt|md|json)$/i.test(item.name))include(repoPath)
      }
    }
    walk(folder)
  }
  for(const file of common)tracked(file)
  for(const file of runtime)include('sandbox-v2/runtime/'+file,'sandbox/'+file)
  const ids=[]
  for(const name of readdirSync(join(sandbox,'skills')).filter(n=>n.endsWith('.json')).sort()){
    const d=JSON.parse(readFileSync(join(sandbox,'skills',name),'utf8'))
    if (d.schema!=='plaza-sandbox-skill/1'||name!==d.id+'.json')throw Error('技能声明无效 '+name)
    ids.push(d.id)
    if (d.capabilities?.talent && d.talent?.mode !== 'workflow') tracked('.agents/skills/talent-data-query')
    for(const id of d.skills){
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id))throw Error('技能目录无效')
      tracked('.agents/skills/'+id)
    }
    for(const file of [...d.extensions??[],...d.instructions??[]]){
      if (!file.startsWith('/opt/plaza/'))throw Error('扩展路径须位于 /opt/plaza')
      const dest=file.slice('/opt/plaza/'.length)
      if(dest.startsWith('sandbox/'))include('sandbox-v2/runtime/'+dest.slice(8),dest)
      else tracked(dest)
    }
    for(const resource of d.resources??[]){
      if(typeof resource==='object' && resource.untracked===true)corpus(resource.path)
      else tracked(typeof resource==='string'?resource:resource.path)
    }
  }
  if(!ids.length)throw Error('没有已登记技能')
  // Install the gateway CLI at the original path used by every skill and by offline inspect.
  include('sandbox-v2/runtime/talent-query-gateway.mjs','.agents/skills/talent-data-query/scripts/query.mjs')
  const context=mkdtempSync(join(tmpdir(),'plaza-skill-image-'))
  try{
    const hash=createHash('sha256')
    for(const [dest,source] of [...from].sort(([a],[b])=>a.localeCompare(b,'en'))){
      const data=readFileSync(source)
      if (!data.subarray(0,4096).includes(0) && /\bsk-[A-Za-z0-9_-]{24,}\b/.test(data.toString('utf8')))throw Error('资源包含疑似凭据 '+dest)
      hash.update(dest+'\0').update(createHash('sha256').update(data).digest())
      mkdirSync(dirname(join(context,'repo',dest)),{recursive:true})
      copyFileSync(source,join(context,'repo',dest))
    }
    for(const [file,source] of [['Dockerfile',join(here,'Dockerfile')],['task-entrypoint.sh',join(sandbox,'runtime/task-entrypoint.sh')]]){
      copyFileSync(source,join(context,file))
      hash.update(file+'\0').update(readFileSync(source))
    }
    const tag='plaza-sandbox-skills:'+base.piVersion, digest=hash.digest('hex')
    execFileSync('docker',['build','--pull=false','--build-arg','RUNTIME_PARENT='+base.tag,
      '--label','plaza.sandbox.bundle.digest='+digest,'--label','plaza.sandbox.parent.id='+base.id,'--tag',tag,context],{stdio:'inherit'})
    const image=inspect(tag)
    if(image.RootFS.Layers.length<base.layers.length || !base.layers.every((layer,i)=>image.RootFS.Layers[i]===layer))throw Error('镜像父层不符')
    const lock = parseImageLock({
      name: 'plaza-sandbox-skills', tag, id: image.Id,
      repoDigest: (image.RepoDigests ?? []).find(d => d.startsWith('plaza-sandbox-skills@'))?.split('@')[1] ?? null,
      piVersion: base.piVersion, piIntegrity: base.piIntegrity, nodeVersion: base.nodeVersion,
      baseReference: base.baseReference, baseDigest: base.baseDigest, user: base.user,
      entrypoint: base.entrypoint, layers: image.RootFS.Layers,
    })
    const problems=verifyImage(image,lock,image.Architecture)
    if(problems.length)throw Error(problems.join('；'))
    const target=join(sandbox,'skills-image.lock.json'), tmp=target+'.'+randomUUID()+'.tmp'
    writeFileSync(tmp,JSON.stringify({...lock,profile:'skills',parent:{id:base.id,layers:base.layers.length},bundle:{sha256:digest,files:from.size,skills:ids}},null,2)+'\n')
    renameSync(tmp,target)
    console.log('登记通用镜像',tag,image.Id,from.size+' 个文件',ids.join('、'))
  }finally{rmSync(context,{recursive:true,force:true})}
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  buildSkillsImage().catch(error=>{console.error(error.message);process.exitCode=1})
}

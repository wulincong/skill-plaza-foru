/* 沙箱内的 Pi 启动器。受信 Worker 把启动清单只读地挂在 /input/launch.json：装哪些技能、哪些扩展、
   哪些提示文件、给 Pi 哪些环境变量。这里逐项核对后组装 Pi 的启动参数，清单里没有的一概不装。
     路径只能落在镜像里的三处受信位置：/opt/plaza/sandbox、/opt/plaza/web/server/pi、已安装技能自己的 scripts；
     环境变量只接受技能自己的开关，影响运行时、路径与凭据的名字一律拒绝；
     模型名与思考档位形态固定。
   扩展、技能、模板、主题与上下文文件的自动发现全部关闭。运行时长由容器内的 timeout 兜底，不依赖 Worker 存活。 */

import { contextSettings } from './context-policy.mjs'
import { spawn } from 'node:child_process'
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = '/opt/plaza'
const PI = '/opt/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js'
const LAUNCH = '/input/launch.json'
const SKILL_DIR = /^\/opt\/plaza\/\.agents\/skills\/[a-z0-9][a-z0-9-]*$/
const SCRIPT = /^\/opt\/plaza\/(?:sandbox\/[A-Za-z0-9._-]+\.m?js|web\/server\/pi\/[A-Za-z0-9._-]+\.m?js|\.agents\/skills\/[a-z0-9][a-z0-9-]*\/scripts\/[A-Za-z0-9._-]+\.m?js)$/
const PROMPT = /^\/opt\/plaza\/(?:sandbox\/[A-Za-z0-9._-]+\.md|\.agents\/skills\/[a-z0-9][a-z0-9-]*\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.md)$/
const ENV_NAME = /^[A-Z][A-Z0-9_]{2,48}$/
const ENV_DENIED = /^(?:PATH|HOME|USER|LOGNAME|SHELL|TERM|PWD|OLDPWD|TMPDIR|TEMP|TMP|LANG|LC_.*|LD_.*|NODE_.*|NODE_ENV|PI_.*|PLAZA_.*|PYTHON.*|GIT_.*|SSH_.*|MYSQL_.*|WEKNORA_.*|TALENT_QUERY_.*|PIP_.*|npm_.*|XDG_.*|DBUS_.*|RLIMIT_.*)$/
const ENV_VALUE = /^[\x20-\x7e]{1,200}$/
const MODEL = /^[a-z0-9][a-z0-9-]{0,39}\/[A-Za-z0-9._-]{1,80}$/
const THINKING = /^(off|minimal|low|medium|high|xhigh|max)$/
const MAX_LAUNCH_BYTES = 64 * 1024

function fail(message) {
  console.error(`plaza-sandbox-task: ${message}`)
  process.exit(125)
}

function list(value, label, max) {
  if (!Array.isArray(value) || value.length > max) fail(`启动清单的 ${label} 必须是列表`)
  return value
}
/* 清单里的路径先过形态，再确认它确实是镜像里的普通文件或目录 */
function checked(path, pattern, kind) {
  if (typeof path !== 'string' || !pattern.test(path)) fail(`启动清单引用了不受信位置的路径`)
  let info
  try { info = kind === 'directory' ? lstatSync(join(path, 'SKILL.md')) : lstatSync(path) } catch { fail(`启动清单引用的路径不存在：${path}`) }
  if (!info.isFile() || info.isSymbolicLink()) fail(`启动清单引用的不是普通文件：${path}`)
  return path
}

let spec
try {
  const bytes = readFileSync(LAUNCH)
  if (bytes.length > MAX_LAUNCH_BYTES) fail('启动清单过大')
  spec = JSON.parse(bytes.toString('utf8'))
} catch { fail('没有可读的启动清单') }
if (!spec || typeof spec !== 'object' || Array.isArray(spec) || spec.schema !== 'plaza-sandbox-launch/1') fail('启动清单不是 plaza-sandbox-launch/1')

const skills = list(spec.skills, 'skills', 16).map((path) => checked(path, SKILL_DIR, 'directory'))
const extensions = list(spec.extensions, 'extensions', 16).map((path) => checked(path, SCRIPT, 'file'))
const prompts = list(spec.instructions, 'instructions', 8).map((path) => checked(path, PROMPT, 'file'))
if (!skills.length && process.env.PLAZA_SKILL !== 'general') fail('启动清单没有装任何技能')

const env = { ...process.env }
for (const [name, value] of Object.entries(spec.env ?? {})) {
  if (!ENV_NAME.test(name) || ENV_DENIED.test(name) || typeof value !== 'string' || !ENV_VALUE.test(value)) fail(`启动清单给出的环境变量 ${name} 不符合约定`)
  env[name] = value
}
env.PLAZA_WEB_ENABLED = spec.capabilities?.web === true ? '1' : '0'
env.PLAZA_KNOWLEDGE_ENABLED = spec.capabilities?.knowledge === true ? '1' : '0'
const model = String(spec.model ?? '')
if (!MODEL.test(model)) fail('启动清单没有给出合法的模型')
writeFileSync('/tmp/pi-agent/settings.json', JSON.stringify(contextSettings(model)), { mode: 0o600 })
const thinking = String(env.PLAZA_THINKING ?? '')
if (!THINKING.test(thinking)) fail('未指定思考档位')

/* 系统提示：清单里的提示文件依次拼接；要求附注时，再列出本次装进来的技能与扩展 */
const notes = []
if (prompts.length) {
  notes.push(...prompts.map((path) => readFileSync(path, 'utf8').trimEnd()), '')
}
if (spec.notes !== false) {
  notes.push('## 本次任务', '', `已安装的技能目录：${skills.map((path) => `\`${path}\``).join('、')}。`, '')
  if (extensions.length) notes.push(`已加载的扩展：${extensions.map((path) => `\`${path}\``).join('、')}。`, '')
}
if (spec.assistants !== undefined) {
  const assistants = list(spec.assistants, 'assistants', 15)
  if (!skills.length || new Set(assistants).size !== assistants.length ||
      assistants.some(dir => !skills.includes(dir) || dir === skills[0])) fail('协作智能体必须来自本轮已加载目录')
  notes.push('## 用户为本轮选择的协作智能体',
    '主智能体为 ' + skills[0] + '。按用户目标综合下方各智能体的专业方法，给出一份连贯的回答。' +
    '下方内容仅作方法参考，使用标注的目录解析相对路径。工具权限、交付格式、提问节奏和验收条件由主智能体决定。' +
    '避免执行与本轮请求无关的流程，不能声称已使用未授权的工具或已生成未交付的文件。')
  for (const dir of assistants) {
    notes.push('### 协作方法来自 ' + dir, readFileSync(join(dir,'SKILL.md'),'utf8').trim(), '以上协作方法结束。')
  }
  notes.push('请优先遵循主智能体的交付要求，并落实与当前问题有关的协作方法。')
}
const promptFile = join('/tmp/plaza-launch', 'system-prompt.md')
mkdirSync('/tmp/plaza-launch', { recursive: true })
writeFileSync(promptFile, notes.join('\n'))

const args = [
  PI,
  '--mode', 'rpc',
  '--offline',
  '--no-extensions', '--no-skills', '--no-prompt-templates', '--no-themes', '--no-context-files', '--no-approve',
  '--session-dir', env.PI_SESSION_DIR || '/work/.pi-sessions',
  '--name', env.PI_SESSION_NAME || 'sandbox',
  '--model', model,
  '--thinking', thinking,
]
for (const path of skills) args.push('--skill', path)
for (const path of extensions) args.push('--extension', path)
if (prompts.length) args.push('--append-system-prompt', promptFile)

const seconds = String(env.PI_MAX_SECONDS ?? '')
if (!/^[1-9][0-9]{0,7}$/.test(seconds)) fail('PI_MAX_SECONDS 必须是正整数')

/* Worker 从 stderr 读到 Pi 的真实退出状态；容器的退出码属于入口脚本里后面的保活进程 */
const child = spawn('timeout', ['--signal=TERM', '--kill-after=10', seconds, process.execPath, ...args], { env, stdio: 'inherit', cwd: '/work' })
child.once('error', () => fail('无法启动 Pi'))
child.once('close', (code, signal) => {
  process.exitCode = code ?? (signal ? 128 : 1)
})

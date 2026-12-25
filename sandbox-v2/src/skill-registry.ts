/* 受信技能登记：sandbox-v2/skills/<技能名>.json 是一个技能进入沙箱的唯一入口。
   任务 API、Worker、执行器与镜像构建都只读这份登记，不按技能名分支：
   声明里写明装哪些技能、哪些扩展与提示文件、能拿哪些能力、停在哪个安全点、留存哪些记录。
   普通技能只需 SKILL.md、声明和自身资源；需要额外语义的技能（如公众号报告的构建回执校验）
   可以附带一个 hooks 模块，由这里加载。声明在启动时逐项校验，不合法就拒绝启动。 */

import { readdir, readFile, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { DeliveryManifest } from '../../web/server/lib/delivery.ts'
import type { CheckpointShape } from './checkpoint.ts'
import { SandboxError } from './errors.ts'
import { DEFAULT_GATEWAY_LIMITS, type GatewayLimits } from './gateway.ts'
import type { RpcEvent } from './pi-rpc.ts'
import { normalizeLimits, type SandboxLimits } from './spec.ts'
import { wechatScope, type WechatScope } from './wechat-scope.ts'

export const SKILLS_DIR = fileURLToPath(new URL('../skills/', import.meta.url))
export const REPOSITORY = fileURLToPath(new URL('../../', import.meta.url))
export const SANDBOX_DIR = fileURLToPath(new URL('../', import.meta.url))
/* 缺省的业务镜像登记；声明可以用 image 另指一份 */
export const DEFAULT_IMAGE_LOCK = fileURLToPath(new URL('../skills-image.lock.json', import.meta.url))
/* 技能、扩展与提示文件在业务镜像里的安装根：仓库里的相对路径原样放在它下面 */
export const IMAGE_ROOT = '/opt/plaza'
export const SKILL_ID = /^[a-z0-9][a-z0-9-]{1,62}$/
export const DEFAULT_SHM_BYTES = 64 * 1024 * 1024
/* 写进工作区的回合输入文件名 */
const SEED_FILE = /^[a-z0-9][a-z0-9-]{0,48}\.json$/
const RESERVED_SEEDS = ['task-input.json', 'delivery.json']
const PLACEHOLDER = /\{\{([A-Za-z][A-Za-z0-9_]*)\}\}/g
/* 扩展与提示文件只能引用镜像里三处受信位置：沙箱运行时、广场的 Pi 扩展目录、已安装技能自己的 scripts */
const IMAGE_SCRIPT = /^\/opt\/plaza\/(?:sandbox\/[A-Za-z0-9._-]+\.m?js|web\/server\/pi\/[A-Za-z0-9._-]+\.m?js|\.agents\/skills\/[a-z0-9][a-z0-9-]*\/scripts\/[A-Za-z0-9._-]+\.m?js)$/
const IMAGE_PROMPT = /^\/opt\/plaza\/(?:sandbox\/[A-Za-z0-9._-]+\.md|\.agents\/skills\/[a-z0-9][a-z0-9-]*\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.md)$/
/* 运行环境变量只给技能自己的开关用；影响运行时、路径与凭据的名字不开放 */
const RUN_ENV_NAME = /^[A-Z][A-Z0-9_]{2,48}$/
const RUN_ENV_DENIED = /^(?:PATH|HOME|USER|LOGNAME|SHELL|TERM|PWD|OLDPWD|TMPDIR|TEMP|TMP|LANG|LC_.*|LD_.*|NODE_.*|NODE_ENV|PI_.*|PLAZA_.*|PYTHON.*|GIT_.*|SSH_.*|MYSQL_.*|WEKNORA_.*|TALENT_QUERY_.*|PIP_.*|npm_.*|XDG_.*|DBUS_.*|RLIMIT_.*)$/
const RUN_ENV_VALUE = /^[\x20-\x7e]{1,200}$/

export type TalentScope = WechatScope

/* 一次执行的回合上下文：技能侧的提示、输入文件与补发规则只从这里取值 */
export interface TurnContext {
  runId: string
  taskId: string | null
  attemptId: string | null
  ownerId: string
  skill: string
  requestText: string
  /* 最初那次执行的开始时间（毫秒）；续跑沿用，技能据此判断数据是否属于本轮 */
  startedAt: number
  resumed: boolean
}

/* 回合结束时的状态，供技能侧判断要不要补发一次指令 */
export interface TurnState {
  runId: string
  requestText: string
  turn: { settled: boolean; reason: string | null; finalText: string; toolCalls: number; failedToolCalls: number; toolsByName: Record<string, number> }
  /* 某个工具最近一次返回时的业务状态（工具结果里的 details.status） */
  statusOf(tool: string): string
  /* 本次执行是否向用户发过提问或决策卡 */
  askedUser(): boolean
  /* 网关是否已经放行过取数 */
  talentRequested(): boolean
  resumed: boolean
  pauseHit: boolean
}

/* 技能侧的可选语义。缺省实现都写在登记里：按模板渲染提示、读工作区根目录的 delivery.json。 */
export interface SkillHooks {
  prepare?(ctx: TurnContext): Promise<Record<string, string>>
  /* 提交时判断这段任务内容是否属于本技能；缺省只要求非空 */
  accepts?(requestText: string): boolean
  /* 首轮提示与续跑提示；缺省按声明的模板渲染 */
  prompt?(ctx: TurnContext): string
  resumePrompt?(ctx: TurnContext): string
  /* 写进工作区的回合输入文件（文件名 → 内容）；缺省按声明的模板渲染 */
  seeds?(ctx: TurnContext): Record<string, string>
  /* 随运行变化的 Pi 进程环境变量（如管理后台配置的档位）；与声明的 env 合并后按同一规则校验 */
  env?(ctx: TurnContext, settings: { thinking: string; actionThinking: string }): Record<string, string> | undefined
  /* 任务内容对应的取数范围；缺省由请求文字推导 */
  scope?(requestText: string): TalentScope | undefined
  /* 从已留存的运行记录里读出交付清单；缺省读工作区根目录的 delivery.json */
  delivery?(recordsDir: string, ctx: { startedAt: number }): DeliveryManifest | undefined | Promise<DeliveryManifest | undefined>
  /* 成品进入私有存储之前的技能校验；抛出错误即不登记 */
  verify?(staging: string, recordsDir: string, manifest: DeliveryManifest): Promise<void>
  /* 回合结束后的一次有界补发；返回提示文字，null 表示不补发 */
  followUp?(state: TurnState): { reason: string; prompt: string } | null
}

export interface SafePointDeclaration {
  /* 这些工具结束时 */
  tools: string[]
  /* 且工具结果里的业务状态等于它 */
  status?: string
  /* 且这次调用的命令匹配这个正则（最多 200 个字符） */
  command?: string
  /* 停下时的业务阶段名 */
  phase: string
}

export interface CheckpointDeclaration {
  /* 快照格式名；缺省 plaza-checkpoint/1。公众号报告沿用最初的 wechat-checkpoint/1 */
  schema?: string
  /* 快照所属的业务阶段；缺省同安全点的阶段名 */
  phase?: string
  /* 要存进快照的工作区路径（文件或目录） */
  roots: string[]
  /* 其中必须存在的路径；不在其中的根写不出来时不收 */
  requires: string[]
}

/* 声明文件 sandbox-v2/skills/<技能名>.json 的形状 */
export interface SkillDeclaration {
  schema: 'plaza-sandbox-skill/1'
  id: string
  name: string
  description: string
  /* 不在任务页的技能选择里出现，只能由调用方按名字提交 */
  hidden?: boolean
  /* 镜像登记文件，相对 sandbox-v2；缺省 skills-image.lock.json */
  image?: string
  /* 装进沙箱的技能目录（.agents/skills 下的名字），第一个是主技能 */
  skills: string[]
  /* Pi 扩展，镜像内的路径 */
  extensions?: string[]
  /* 追加给 Pi 的系统提示文件，镜像内的路径 */
  instructions?: string[]
  /* 是否把本次安装的技能与可用工具追加进系统提示；缺省追加 */
  launchNotes?: boolean
  /* 只给这个技能的 Pi 进程环境变量 */
  env?: Record<string, string>
  /* 思考档位取会话的全局档位，还是报告专用档位；缺省 session */
  thinking?: 'session' | 'report'
  limits?: Partial<SandboxLimits>
  shmBytes?: number
  gateway?: Partial<GatewayLimits>
  capabilities: { talent: boolean; web: boolean; knowledge: boolean }
  /* 允许的取数指标：report 是公众号报告的汇总指标，registered 是共享查询技能登记的全部指标，也可以逐项列出 */
  talent?: { metrics: 'report' | 'registered' | string[]; mode?: 'native' | 'workflow' }
  /* 首轮提示模板，{{requestText}} 处放入任务原文 */
  prompt: string
  /* 续跑提示模板；缺省沿用首轮提示 */
  resumePrompt?: string
  /* 模板里可以引用的常量：从仓库内的模块导出读取 */
  values?: Record<string, { module: string; export: string }>
  /* 技能自己的回合输入文件名，内容取 hooks.seeds；声明后平台不再写 task-input.json */
  input?: string
  /* 额外写进工作区的 JSON 文件：文件名 → 对象模板，字符串里的 {{name}} 会被回合上下文替换 */
  seeds?: Record<string, Record<string, unknown>>
  /* 成品是否必需；缺省必需。设为 false 时回合正常结束、没有成品也算完成，答复在最终文本里 */
  delivery?: { required?: boolean }
  /* 随运行留存的记录路径，支持一段 * 通配；不存在的路径跳过 */
  records?: string[]
  pause?: { safePoint: SafePointDeclaration; checkpoint: CheckpointDeclaration }
  /* hooks 模块，相对本目录；缺省找 <技能名>.ts */
  hooks?: string
  /* 随技能装进镜像的仓库路径（仓库根下的相对路径）；对象形式的 untracked 放开“必须是 git 已跟踪文件”的要求 */
  resources?: (string | { path: string; untracked?: boolean })[]
}

export interface SkillLaunch {
  assistants?: string[]
  skills: string[]
  extensions: string[]
  instructions: string[]
  env: Record<string, string>
  notes: boolean
  capabilities: SkillDeclaration['capabilities']
}

export interface SkillSpec {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly hidden: boolean
  readonly declaration: SkillDeclaration
  /* 宿主上的镜像登记文件 */
  readonly imageFile: string
  readonly limits: SandboxLimits
  readonly shmBytes: number
  readonly gateway: GatewayLimits
  readonly thinking: 'session' | 'report'
  readonly capabilities: { talent: boolean; web: boolean; knowledge: boolean }
  /* 声明了取数能力时允许的指标 */
  readonly metrics: string[] | null
  readonly hooks: SkillHooks
  readonly deliveryRequired: boolean
  readonly pause: { safePoint: SafePointDeclaration; checkpoint: CheckpointDeclaration; command: RegExp | null } | null
  readonly records: string[]
  /* 写进沙箱的启动清单 */
  readonly launch: SkillLaunch
  readonly values: Record<string, string>
  /* 模板里的 {{name}} 逐个替换 */
  render(template: string, ctx: TurnContext): string
}

export interface SkillRegistry {
  /* 按技能名取声明；没有登记返回 null */
  get(id: string): SkillSpec | null
  /* 全部已登记技能，按名字排序 */
  all(): SkillSpec[]
  /* 任务页可选的技能 */
  listed(): SkillSpec[]
}

/** Assistants contribute their installed methods. Only the primary skill
 * controls the gateway, hooks, execution environment and delivery contract. */
export function composeChatSkills(registry: SkillRegistry, primary: SkillSpec, ids?: string[]): SkillSpec {
  if (!ids) return primary
  if (primary.hidden || ids[0] !== primary.id || ids.length < 2 || new Set(ids).size !== ids.length)
    throw new SandboxError('INVALID_SPEC', '智能体组合无效')
  const skills = new Set(primary.launch.skills)
  const assistants = ids.slice(1).map(id => {
    const other = registry.get(id)
    if (!other || other.hidden || other.imageFile !== primary.imageFile || !other.launch.skills[0])
      throw new SandboxError('INVALID_SPEC', '协作智能体未登记或运行环境不同')
    for (const path of other.launch.skills) skills.add(path)
    return other.launch.skills[0]
  })
  if (skills.size > 16) throw new SandboxError('INVALID_SPEC', '组合所需的技能目录过多')
  return { ...primary, launch:{ ...primary.launch, skills:[...skills], assistants } }
}

export const installedPath = (slug: string): string => `${IMAGE_ROOT}/.agents/skills/${slug}`
/* 镜像内的路径对应的仓库文件：登记在这里校验它存在，免得到沙箱里才发现缺文件。
   /opt/plaza/sandbox 下装的是 sandbox-v2/runtime，其余路径与仓库相对路径一一对应 */
export const repositoryFile = (imagePath: string): string => {
  const rel = relative(IMAGE_ROOT, imagePath)
  return rel.startsWith('sandbox/') ? resolve(SANDBOX_DIR, 'runtime', rel.slice('sandbox/'.length)) : resolve(REPOSITORY, rel)
}

function inside(root: string, file: string): boolean {
  const rel = relative(root, file)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function slug(value: unknown): value is string {
  return typeof value === 'string' && SKILL_ID.test(value) && !value.includes('--')
}

/* 工作区路径：相对路径，各段不为空、不回退；记录与快照允许隐藏目录（.pi-sessions）。
   通配只给一段用，且不能是最后一段：例如任务数据子目录中的 result.json。 */
function workPath(value: unknown, wildcard = false): value is string {
  if (typeof value !== 'string' || !value || value.length > 200 || /[\\\x00-\x1f]/.test(value) || value.startsWith('/')) return false
  const parts = value.replace(/\/+$/, '').split('/')
  const wild = parts.filter((part) => part.includes('*'))
  return parts.every((part) => part !== '' && part !== '.' && part !== '..' && (!part.includes('*') || (wildcard && /^[A-Za-z0-9_-]*\*[A-Za-z0-9_-]*$/.test(part)))) && wild.length <= 1 && !parts.at(-1)!.includes('*')
}
/* 快照的根与必需路径要原样写进还原命令，只接受字母、数字、点、下划线与连字符 */
const CHECKPOINT_PATH = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/

export function declarationProblems(declaration: unknown, file: string): string[] {
  const d = declaration as Partial<SkillDeclaration> & Record<string, unknown>
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['不是对象']
  const issues: string[] = []
  const need = (ok: boolean, message: string) => {
    if (!ok) issues.push(message)
  }
  need(d.schema === 'plaza-sandbox-skill/1', 'schema 必须是 plaza-sandbox-skill/1')
  need(slug(d.id) && d.id === file.replace(/\.json$/, ''), 'id 必须是小写字母、数字与连字符，并与文件名一致')
  need(typeof d.name === 'string' && d.name.trim().length > 0 && d.name.length <= 60, 'name 必须是 1–60 个字符')
  need(typeof d.description === 'string' && d.description.length <= 500, 'description 必须是不超过 500 字的字符串')
  const general = d.id === 'general' && d.hidden && Array.isArray(d.skills) && d.skills.length === 0
  need(Array.isArray(d.skills) && (general || d.skills.length > 0) && d.skills.every(slug), 'skills 必须是非空的技能目录名列表')
  need(general || d.skills?.[0] === d.id, 'skills 的第一项必须是主技能，与 id 一致')
  need(Array.isArray(d.skills) && new Set(d.skills).size === d.skills.length, 'skills 不能重复')
  for (const [label, pattern] of [['extensions', IMAGE_SCRIPT], ['instructions', IMAGE_PROMPT]] as const) {
    const items = d[label]
    if (items === undefined) continue
    if (!Array.isArray(items) || items.length > 32 || !items.every((item) => typeof item === 'string' && pattern.test(item))) {
      issues.push(label === 'extensions' ? 'extensions 只能引用 /opt/plaza/sandbox、/opt/plaza/web/server/pi 或已安装技能 scripts 下的脚本' : 'instructions 只能引用 /opt/plaza/sandbox 或已安装技能目录下的 Markdown')
    }
  }
  if (d.env !== undefined) {
    if (!d.env || typeof d.env !== 'object' || Array.isArray(d.env)) issues.push('env 必须是对象')
    else {
      for (const [name, value] of Object.entries(d.env)) {
        need(RUN_ENV_NAME.test(name) && !RUN_ENV_DENIED.test(name), `环境变量 ${name} 不开放给技能声明`)
        need(typeof value === 'string' && RUN_ENV_VALUE.test(value), `环境变量 ${name} 的取值无效`)
      }
    }
  }
  need(d.thinking === undefined || d.thinking === 'session' || d.thinking === 'report', 'thinking 只能是 session 或 report')
  const caps = d.capabilities as Record<string, unknown> | undefined
  if (!caps || typeof caps !== 'object' || Array.isArray(caps)) issues.push('capabilities 必须是对象')
  else {
    for (const key of ['talent', 'web', 'knowledge']) need(typeof caps[key] === 'boolean', `capabilities.${key} 必须是布尔值`)
    if (caps.talent === true) {
      need(d.talent?.mode === undefined || ['native','workflow'].includes(d.talent.mode), 'talent.mode 必须是 native 或 workflow')
      const metrics = d.talent?.metrics
      need(metrics === undefined || metrics === 'report' || metrics === 'registered' || (Array.isArray(metrics) && metrics.length > 0 && metrics.length <= 64 && metrics.every((m) => typeof m === 'string' && /^[a-z_.]+$/.test(m))), 'talent.metrics 必须是 report、registered 或指标名列表')
    }
  }
  const seededRequest = Object.entries(d.seeds ?? {}).some(([name, seed]) =>
    typeof d.prompt === 'string' && d.prompt.includes('/work/' + name) && [...stringsOf(seed)].some(value => value.includes('{{requestText}}')))
  need(typeof d.prompt === 'string' && d.prompt.length > 0 && d.prompt.length <= 20000 && (d.prompt.includes('{{requestText}}') || seededRequest), 'prompt 必须包含请求原文或指向包含原文的输入文件，长度不超过 20000 字')
  need(d.resumePrompt === undefined || (typeof d.resumePrompt === 'string' && d.resumePrompt.length <= 20000), 'resumePrompt 必须是不超过 20000 字的字符串')
  if (d.values !== undefined) {
    if (!d.values || typeof d.values !== 'object' || Array.isArray(d.values)) issues.push('values 必须是对象')
    else {
      for (const [key, entry] of Object.entries(d.values)) {
        need(/^[A-Za-z][A-Za-z0-9_]*$/.test(key) && !['requestText', 'skill'].includes(key), `values 的键 ${key} 无效或与保留名冲突`)
        const source = entry as { module?: unknown; export?: unknown } | null
        need(Boolean(source) && typeof source?.module === 'string' && typeof source?.export === 'string' && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(source.export), `values.${key} 必须给出 module 与 export`)
        need(typeof source?.module === 'string' && inside(REPOSITORY, resolve(SKILLS_DIR, source.module)), `values.${key} 的模块必须在本仓库内`)
      }
    }
  }
  need(d.input === undefined || (typeof d.input === 'string' && SEED_FILE.test(d.input) && !RESERVED_SEEDS.includes(d.input)), 'input 必须是工作区根目录下的 .json 文件名，且不能占用 task-input.json')
  if (d.seeds !== undefined) {
    if (!d.seeds || typeof d.seeds !== 'object' || Array.isArray(d.seeds)) issues.push('seeds 必须是对象')
    else {
      for (const [name, value] of Object.entries(d.seeds)) {
        need(SEED_FILE.test(name) && !RESERVED_SEEDS.includes(name), `seeds 的文件名 ${name} 无效或占用了保留名`)
        need(Boolean(value) && typeof value === 'object' && !Array.isArray(value), `seeds.${name} 必须是对象`)
      }
    }
  }
  need(d.delivery === undefined || (typeof d.delivery === 'object' && d.delivery !== null && !Array.isArray(d.delivery) && ((d.delivery as { required?: unknown }).required === undefined || typeof (d.delivery as { required?: unknown }).required === 'boolean')), 'delivery 必须是 { required }')
  need(d.records === undefined || (Array.isArray(d.records) && d.records.length <= 64 && d.records.every((item) => workPath(item, true))), 'records 必须是工作区内的相对路径')
  if (d.pause !== undefined) {
    const pause = d.pause as Partial<NonNullable<SkillDeclaration['pause']>> | null | undefined
    const point = pause?.safePoint
    const checkpoint = pause?.checkpoint
    need(Boolean(point && checkpoint), 'pause 必须同时给出 safePoint 与 checkpoint')
    if (point) {
      need(/^[a-z0-9_-]{1,64}$/.test(point.phase ?? ''), 'pause.safePoint.phase 必须是简短的小写标识')
      need(Array.isArray(point.tools) && point.tools.length > 0 && point.tools.length <= 16 && point.tools.every((tool) => typeof tool === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(tool)), 'pause.safePoint.tools 必须是工具名列表')
      need(point.status === undefined || (typeof point.status === 'string' && point.status.length > 0 && point.status.length <= 64), 'pause.safePoint.status 无效')
      need(point.command === undefined || (typeof point.command === 'string' && point.command.length > 0 && point.command.length <= 200), 'pause.safePoint.command 必须是不超过 200 个字符的正则')
      if (typeof point.command === 'string') {
        try {
          new RegExp(point.command)
        } catch {
          issues.push('pause.safePoint.command 不是合法的正则')
        }
      }
    }
    if (checkpoint) {
      need(checkpoint.schema === undefined || (typeof checkpoint.schema === 'string' && /^[a-z0-9-]+\/1$/.test(checkpoint.schema)), 'pause.checkpoint.schema 必须是 <名字>/1')
      need(checkpoint.phase === undefined || (typeof checkpoint.phase === 'string' && /^[a-z0-9_-]{1,64}$/.test(checkpoint.phase)), 'pause.checkpoint.phase 必须是简短的小写标识')
      need(Array.isArray(checkpoint.roots) && checkpoint.roots.length > 0 && checkpoint.roots.length <= 32 && checkpoint.roots.every((item) => typeof item === 'string' && CHECKPOINT_PATH.test(item)), 'pause.checkpoint.roots 必须是工作区内的相对路径')
      need(Array.isArray(checkpoint.requires) && checkpoint.requires.length <= 32 && checkpoint.requires.every((item) => typeof item === 'string' && CHECKPOINT_PATH.test(item) && checkpoint.roots.some((root) => item === root || item.startsWith(`${root}/`))), 'pause.checkpoint.requires 必须落在 roots 之内')
    }
  }
  if (d.resources !== undefined) {
    need(Array.isArray(d.resources) && d.resources.length <= 64, 'resources 必须是列表')
    for (const item of (d.resources as unknown[]) ?? []) {
      const path = typeof item === 'string' ? item : (item as { path?: unknown } | null)?.path
      need(typeof path === 'string' && path.length > 0 && !isAbsolute(path) && !path.split('/').some((part) => part === '' || part === '.' || part === '..'), `resources 的路径无效：${String(path)}`)
    }
  }
  need(d.hooks === undefined || (typeof d.hooks === 'string' && d.hooks.length > 0), 'hooks 必须是相对本目录的模块路径')
  return issues
}

/* 模板里的 {{name}}：回合上下文里的字段，或声明里登记的常量 */
const CONTEXT_FIELDS: Record<string, (ctx: TurnContext) => string> = {
  requestText: (ctx) => ctx.requestText,
  skill: (ctx) => ctx.skill,
  runId: (ctx) => ctx.runId,
  startedAt: (ctx) => String(ctx.startedAt),
  taskId: (ctx) => ctx.taskId ?? '',
  attemptId: (ctx) => ctx.attemptId ?? '',
  ownerId: (ctx) => ctx.ownerId,
}
function render(template: string, ctx: TurnContext, values: Record<string, string>): string {
  return template.replace(PLACEHOLDER, (whole, name: string) => {
    const field = Object.hasOwn(CONTEXT_FIELDS, name) ? CONTEXT_FIELDS[name] : undefined
    if (field) return field(ctx)
    return Object.hasOwn(values, name) ? values[name] : whole
  })
}

/* 把对象模板里的字符串逐个渲染，输出工作区里的 JSON。整段只是一个占位符时保留字段的类型：startedAt 是数字 */
function renderSeed(value: unknown, ctx: TurnContext, values: Record<string, string>): unknown {
  if (typeof value === 'string') {
    const whole = /^\{\{([A-Za-z][A-Za-z0-9_]*)\}\}$/.exec(value)
    if (whole && whole[1] === 'startedAt') return ctx.startedAt
    return render(value, ctx, values)
  }
  if (Array.isArray(value)) return value.map((item) => renderSeed(item, ctx, values))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, renderSeed(item, ctx, values)]))
  return value
}

function* stringsOf(value: unknown): Generator<string> {
  if (typeof value === 'string') yield value
  else if (Array.isArray(value)) for (const item of value) yield* stringsOf(item)
  else if (value && typeof value === 'object') for (const item of Object.values(value as Record<string, unknown>)) yield* stringsOf(item)
}

async function exists(file: string): Promise<'file' | 'directory' | null> {
  try {
    const info = await stat(file)
    return info.isDirectory() ? 'directory' : info.isFile() ? 'file' : null
  } catch {
    return null
  }
}

async function metricsOf(declaration: SkillDeclaration): Promise<string[] | null> {
  if (!declaration.capabilities.talent) return null
  const choice = declaration.talent?.metrics ?? 'registered'
  if (Array.isArray(choice)) return [...new Set(choice)]
  if (choice === 'registered') {
    const core = (await import(pathToFileURL(resolve(REPOSITORY, 'scripts/talent-data/core.mjs')).href)) as { METRICS: Record<string, unknown> }
    return Object.keys(core.METRICS)
  }
  const report = (await import(pathToFileURL(resolve(REPOSITORY, '.agents/skills/wechat-report/scripts/collect_data.mjs')).href)) as { SECTION_METRICS: Record<string, readonly string[]> }
  return [...new Set(Object.values(report.SECTION_METRICS).flat())]
}

async function constantsOf(declaration: SkillDeclaration, file: string): Promise<Record<string, string>> {
  const values: Record<string, string> = {}
  for (const [key, source] of Object.entries(declaration.values ?? {})) {
    const module = (await import(pathToFileURL(resolve(SKILLS_DIR, source.module)).href)) as Record<string, unknown>
    const value = module[source.export]
    if (typeof value !== 'string') throw invalid(file, `values.${key}：${source.module} 没有导出字符串 ${source.export}`)
    values[key] = value
  }
  return values
}

async function hooksOf(declaration: SkillDeclaration, file: string): Promise<SkillHooks> {
  const module = declaration.hooks ?? ((await exists(join(SKILLS_DIR, `${declaration.id}.ts`))) === 'file' ? `./${declaration.id}.ts` : null)
  if (!module) return {}
  const path = resolve(SKILLS_DIR, module)
  if (!inside(REPOSITORY, path)) throw invalid(file, `hooks 模块必须在本仓库内：${module}`)
  const loaded = (await import(pathToFileURL(path).href)) as Record<string, unknown>
  const hooks = loaded.hooks ?? loaded.default
  if (!hooks || typeof hooks !== 'object') throw invalid(file, `hooks 模块 ${module} 没有导出 hooks 对象`)
  return hooks as SkillHooks
}

const invalid = (file: string, message: string): SandboxError => new SandboxError('INVALID_SPEC', `技能登记 ${file}：${message}`)

async function resolveSpec(declaration: SkillDeclaration, file: string): Promise<SkillSpec> {
  const values = await constantsOf(declaration, file)
  const hooks = await hooksOf(declaration, file)
  const known = new Set([...Object.keys(CONTEXT_FIELDS), ...Object.keys(values)])
  for (const template of [declaration.prompt, declaration.resumePrompt ?? '', ...[...stringsOf(declaration.seeds ?? {})]]) {
    for (const match of template.matchAll(PLACEHOLDER)) if (!known.has(match[1])) throw invalid(file, `模板里引用了未登记的常量 {{${match[1]}}}`)
  }
  /* 扩展、提示文件与技能目录都要在仓库里找得到，镜像构建时按同样的相对路径装进去 */
  const extensions = new Set(['/opt/plaza/sandbox/provider-gateway.js', '/opt/plaza/sandbox/document-tools.mjs', ...(declaration.extensions ?? [])])
  if (declaration.capabilities.web || declaration.capabilities.knowledge) extensions.add('/opt/plaza/sandbox/shared-tools.mjs')
  if (declaration.capabilities.talent && declaration.talent?.mode !== 'workflow') extensions.add('/opt/plaza/sandbox/talent-tools.mjs')
  const sources: [image: string, kind: 'file' | 'directory'][] = [
    ...[...extensions].map((item) => [item, 'file'] as [string, 'file']),
    ...(declaration.instructions ?? []).map((item) => [item, 'file'] as [string, 'file']),
    ...declaration.skills.map((item) => [installedPath(item), 'directory'] as [string, 'directory']),
  ]
  for (const [image, kind] of sources) {
    const path = repositoryFile(image)
    if ((await exists(kind === 'directory' ? join(path, 'SKILL.md') : path)) === null) throw invalid(file, `仓库里找不到 ${relative(REPOSITORY, path)}${kind === 'directory' ? '/SKILL.md' : ''}`)
  }
  for (const item of declaration.resources ?? []) {
    const path = typeof item === 'string' ? item : item.path
    if (!(await exists(resolve(REPOSITORY, path)))) throw invalid(file, `仓库里找不到 resources 路径 ${path}`)
  }
  return {
    id: declaration.id,
    name: declaration.name.trim(),
    description: declaration.description.trim(),
    hidden: declaration.hidden === true,
    declaration,
    imageFile: declaration.image ? resolve(SANDBOX_DIR, declaration.image) : DEFAULT_IMAGE_LOCK,
    limits: normalizeLimits(declaration.limits ?? {}),
    shmBytes: declaration.shmBytes ?? DEFAULT_SHM_BYTES,
    gateway: { ...DEFAULT_GATEWAY_LIMITS, ...declaration.gateway },
    thinking: declaration.thinking ?? 'session',
    capabilities: { ...declaration.capabilities },
    metrics: await metricsOf(declaration),
    hooks,
    deliveryRequired: declaration.delivery?.required !== false,
    pause: declaration.pause
      ? { safePoint: declaration.pause.safePoint, checkpoint: declaration.pause.checkpoint, command: declaration.pause.safePoint.command ? new RegExp(declaration.pause.safePoint.command) : null }
      : null,
    records: declaration.records ?? [],
    launch: {
      skills: declaration.skills.map(installedPath),
      extensions: [...extensions],
      instructions: declaration.instructions ?? [],
      env: Object.fromEntries(Object.entries(declaration.env ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
      notes: declaration.launchNotes !== false,
      capabilities: { ...declaration.capabilities },
    },
    values,
    render: (template, ctx) => render(template, ctx, values),
  }
}

/* 平台写给每个技能的标准回合输入：没有自带输入文件的技能从 /work/task-input.json 读到它 */
export function standardSeed(ctx: TurnContext): string {
  return `${JSON.stringify({
    schema: 'plaza-task-input/1',
    runId: ctx.runId,
    taskId: ctx.taskId,
    attemptId: ctx.attemptId,
    skill: ctx.skill,
    startedAt: ctx.startedAt,
    requestText: ctx.requestText.slice(0, 12000),
  })}\n`
}

/* 这次执行写进工作区的全部回合输入。技能声明了 input 时只写它自己的，否则再补一份平台标准的 */
export function seedsOf(spec: SkillSpec, ctx: TurnContext): Record<string, string> {
  const own = spec.hooks.seeds
    ? spec.hooks.seeds(ctx)
    : Object.fromEntries(Object.entries(spec.declaration.seeds ?? {}).map(([name, value]) => [name, `${JSON.stringify(renderSeed(value, ctx, spec.values), null, 2)}\n`]))
  for (const [name, content] of Object.entries(own)) {
    if (!SEED_FILE.test(name) || RESERVED_SEEDS.includes(name)) throw new SandboxError('INVALID_SPEC', `技能 ${spec.id} 的回合输入文件名无效：${name}`)
    if (typeof content !== 'string' || content.length > 256 * 1024) throw new SandboxError('INVALID_SPEC', `技能 ${spec.id} 的回合输入 ${name} 为空或超过 256KB`)
  }
  if (spec.capabilities.talent && spec.declaration.talent?.mode !== 'workflow' && !own['talent-query-turn.json']) {
    own['talent-query-turn.json'] = JSON.stringify({
      schema: 'talent-query-turn/1', runId: ctx.runId, startedAt: ctx.startedAt, caller: ctx.skill, messages: [ctx.requestText],
    }) + '\n'
  }
  if (spec.declaration.input) {
    if (!(spec.declaration.input in own)) throw new SandboxError('INVALID_SPEC', `技能 ${spec.id} 声明了输入文件 ${spec.declaration.input}，但没有生成它`)
    return own
  }
  return { ...own, 'task-input.json': standardSeed(ctx) }
}

/* 首轮提示与续跑提示：续跑沿用原回合输入，提示按续跑模板或技能侧的规则给出 */
export function promptOf(spec: SkillSpec, ctx: TurnContext): string {
  if (ctx.resumed) return spec.hooks.resumePrompt ? spec.hooks.resumePrompt(ctx) : spec.declaration.resumePrompt ? spec.render(spec.declaration.resumePrompt, ctx) : firstPrompt(spec, ctx)
  return firstPrompt(spec, ctx)
}
function firstPrompt(spec: SkillSpec, ctx: TurnContext): string {
  return spec.hooks.prompt ? spec.hooks.prompt(ctx) : spec.render(spec.declaration.prompt, ctx)
}

/** 模型只交回开场计划且一个工具都未调用时，允许文件任务提示一次；业务 hook 可以覆盖此规则。 */
export function followUpOf(spec: SkillSpec, state: TurnState) {
  if (spec.hooks.followUp) return spec.hooks.followUp(state)
  const turn = state.turn
  if (!spec.deliveryRequired || !turn.settled || turn.reason || turn.toolCalls || state.askedUser()) return null
  if (!/(?:我将|我会|接下来|首先|现在让我|let me|i will)/i.test(turn.finalText)
      || /[?？]|缺少|请(?:提供|补充|确认|选择)/.test(turn.finalText)) return null
  return { reason: 'no_tools_after_plan', prompt: '请开始执行刚才的计划，调用工具读取输入并完成技能要求的交付。确实缺少必需材料时请说明具体缺口。' }
}

/* 网关授权：能力按声明开放，取数范围由任务内容推导 */
export function grantOf(spec: SkillSpec, ctx: TurnContext) {
  return {
    scope: spec.capabilities.talent ? (spec.hooks.scope ? spec.hooks.scope(ctx.requestText) : wechatScope(ctx.requestText)) : undefined,
    capabilities: {
      talent: spec.capabilities.talent,
      web: spec.capabilities.web,
      knowledge: spec.capabilities.knowledge,
      ...(ctx.ownerId ? { ownerId: ctx.ownerId } : {}),
      ...(spec.metrics ? { metrics: spec.metrics } : {}),
    },
    /* 授权必须覆盖整个执行时限，声明里写得更长时照声明 */
    gatewayLimits: { ...spec.gateway, grantLifetimeMs: Math.max(spec.gateway.grantLifetimeMs, (spec.limits.maxDurationSec + 60) * 1000) },
  }
}

/* Pi 进程的环境变量：声明里的固定项加上技能侧按运行给出的项，逐项按登记的规则校验后交给启动清单 */
export function launchEnv(spec: SkillSpec, ctx: TurnContext, settings: { thinking: string; actionThinking: string }): Record<string, string> {
  const extra = spec.hooks.env?.(ctx, settings) ?? {}
  const merged: Record<string, string> = {}
  for (const [name, value] of Object.entries({ ...spec.launch.env, ...extra })) {
    if (!RUN_ENV_NAME.test(name) || RUN_ENV_DENIED.test(name) || typeof value !== 'string' || !RUN_ENV_VALUE.test(value)) {
      throw new SandboxError('INVALID_SPEC', `技能 ${spec.id} 给出的运行环境变量 ${name} 不符合登记规则`)
    }
    merged[name] = value
  }
  return merged
}

/* 这次工具调用是否落在声明的安全点上：工具名在列表里、正常结束，且业务状态与命令都符合声明 */
export function atSafePoint(spec: SkillSpec, call: { toolName: string; isError: boolean; status: string; command: string | null }): boolean {
  const pause = spec.pause
  if (!pause || !pause.safePoint.tools.includes(call.toolName) || call.isError) return false
  if (pause.safePoint.status !== undefined && call.status !== pause.safePoint.status) return false
  if (pause.command && !(call.command && pause.command.test(call.command))) return false
  return true
}

/* 检查点的形状：按技能声明；格式缺省 plaza-checkpoint/1，阶段名缺省同安全点 */
export function checkpointShape(spec: SkillSpec): CheckpointShape {
  const { checkpoint, safePoint } = spec.pause!
  return { schema: checkpoint.schema ?? 'plaza-checkpoint/1', phase: checkpoint.phase ?? safePoint.phase, roots: checkpoint.roots, requires: checkpoint.requires }
}

/* 提交时的归属判断：技能侧有规则就用它，否则只要求非空 */
export function acceptsOf(spec: SkillSpec, requestText: string): boolean {
  return spec.hooks.accepts ? spec.hooks.accepts(requestText) : requestText.trim().length > 0
}

/* 工具结果里的业务状态（details.status）：安全点与进度事件都看它 */
export function workflowStatus(event: RpcEvent): string {
  const status = (event.result as { details?: { status?: unknown } } | undefined)?.details?.status
  return typeof status === 'string' ? status.slice(0, 64) : ''
}

/** 登记文件与 hooks 模块的发现与校验。结果按进程缓存：一次运行里登记不会变化，新增技能后重启服务即可。 */
let cached: Promise<SkillRegistry> | null = null

async function load(): Promise<Map<string, SkillSpec>> {
  const specs = new Map<string, SkillSpec>()
  let files: string[]
  try {
    files = (await readdir(SKILLS_DIR)).filter((name) => name.endsWith('.json')).sort()
  } catch {
    files = []
  }
  if (!files.length) throw new SandboxError('INVALID_SPEC', `技能登记目录里没有声明：${SKILLS_DIR}`)
  for (const file of files) {
    let parsed: unknown
    try {
      parsed = JSON.parse(await readFile(join(SKILLS_DIR, file), 'utf8'))
    } catch (error) {
      throw invalid(file, `不是合法的 JSON：${error instanceof Error ? error.message : String(error)}`)
    }
    const issues = declarationProblems(parsed, file)
    if (issues.length) throw invalid(file, issues.join('；'))
    const spec = await resolveSpec(parsed as SkillDeclaration, file)
    specs.set(spec.id, spec)
  }
  return specs
}

export function loadSkillRegistry(): Promise<SkillRegistry> {
  cached ??= load().catch((error: unknown) => {
    cached = null
    throw error
  }).then((specs) => ({
    get: (id: string) => specs.get(id) ?? null,
    all: () => [...specs.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    listed: () => [...specs.values()].filter((spec) => !spec.hidden).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  }))
  return cached
}

/* 测试与工具用：清掉缓存，下次重新读登记 */
export function resetSkillRegistry(): void {
  cached = null
}

/* 供镜像构建核对：登记文件名列表 */
export async function declarationFiles(): Promise<string[]> {
  return (await readdir(SKILLS_DIR)).filter((name) => name.endsWith('.json')).sort()
}

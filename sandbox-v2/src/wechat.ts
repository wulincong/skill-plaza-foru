/* 公众号报告的技能侧规则与直接运行入口。
   沙箱编排已交给通用执行器（runner.ts）；这里只剩这个技能自己的语义：提交时的报告意图判断、
   回合输入与提示、取数范围、构建回执里的交付清单、成品校验，以及一次有界补发。
   这些规则由技能登记 sandbox-v2/skills/wechat-report.json 的 hooks 装配，执行器不认识公众号报告。
   长期凭据只出现在网关与共享查询工具内部，不进入沙箱，也不进入运行记录。 */

import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { continuationMarker, needsReportFollowThrough, reportRevisionRequested, reportRuntimeHint, reportTurnIntent } from '../../web/server/lib/reportFollowThrough.ts'
import { readWechatDelivery } from '../../web/server/lib/wechatDelivery.ts'
import { DEFAULT_IMAGE_LOCK, loadSkillRegistry, type SkillHooks } from './skill-registry.ts'
import { CHECKPOINT_TARGET, DEFAULT_STORE, runSkill, type RunOptions, type RunOutcome, type RunProgress, type RunResult } from './runner.ts'
import type { CheckpointRef } from './checkpoint.ts'
import { wechatScope } from './wechat-scope.ts'

/* 技能在镜像里的安装目录，运行提示里的命令指向它 */
export const WECHAT_IMAGE_LOCK_FILE = DEFAULT_IMAGE_LOCK
export const WECHAT_INSTALLED = '/opt/plaza/.agents/skills/wechat-report'
export const ACCEPTANCE_REQUEST = '广东省人工智能产业人才需求，供高职院校专业负责人阅读'
const TURN_SCHEMA = 'plaza-report-turn/1'
const verifyScript = fileURLToPath(new URL('../bin/verify-wechat-files.py', import.meta.url))

/** 首次取数之前，模型有时只读取下一步就返回计划。后续写作、取数及人工决策沿用原处理。 */
export function shouldContinueReportCollection(requestText: string, turn: RunResult['turn'], nextStatus: string, askedUser: boolean, hasTalentRequest: boolean): boolean {
  if (!turn.settled || nextStatus !== 'collection_required' || hasTalentRequest || turn.toolCalls === 0 ||
      turn.toolsByName.report_next !== turn.toolCalls || turn.failedToolCalls > 0) return false
  return needsReportFollowThrough({
    skill: 'wechat-report', request: requestText, answer: turn.finalText, hasDelivery: false, attempts: 0,
    hasQuestion: askedUser || /[？?]|请(?:您)?(?:确认|选择|补充|提供)/.test(turn.finalText),
  })
}

/* 技能登记里 hooks 指向这里 */
export const hooks: SkillHooks = {
  accepts: (text) => reportTurnIntent(text, false, []).enabled,
  /* 回合输入带着本次运行的编号与开始时间：技能扩展据此判断数据是否过期、构建是否属于本轮 */
  seeds: (ctx) => ({
    'report-turn.json': `${JSON.stringify({
      schema: TURN_SCHEMA,
      runId: ctx.runId,
      startedAt: ctx.startedAt,
      enabled: true,
      revision: reportRevisionRequested(ctx.requestText),
      requestText: ctx.requestText.slice(0, 12000),
    })}\n`,
  }),
  prompt: (ctx) => `/skill:wechat-report ${ctx.requestText}${reportRuntimeHint(WECHAT_INSTALLED, '/work', false)}\nplan.json 可省略 execution。需要实时查询时使用 execution.freshness=live。`,
  resumePrompt: (ctx) => `继续完成刚才同一个报告（${ctx.requestText}），已核对数据在本会话工作区。直接调用 report_next，完成当前写作批次和成图。`,
  env: (_ctx, settings) => ({ WECHAT_REPORT_ACTION_THINKING: settings.actionThinking }),
  scope: (text) => wechatScope(text),
  /* 成品清单以构建回执为准：没有本轮回执就不能重新交付旧成品 */
  delivery: (recordsDir, { startedAt }) => readWechatDelivery(recordsDir, startedAt),
  /* 成品进入私有存储之前，用技能自己的核对脚本检查图片与压缩包 */
  verify: async (staging, recordsDir) => {
    const output = join(staging, 'wechat-report/output/public')
    await promisify(execFile)('python3', ['-I', verifyScript, recordsDir, join(output, 'site'), join(output, 'report.zip')], {
      timeout: 30_000, maxBuffer: 64 * 1024,
    })
  },
  /* 仅在首次取数前、只读过下一步、没有待答问题时，在原 Pi 会话内补一次执行指令 */
  followUp: (state) => (shouldContinueReportCollection(state.requestText, state.turn, state.statusOf('report_next'), state.askedUser(), state.talentRequested())
    ? { prompt: `${continuationMarker(state.runId)}\n请按已确定的范围，在当前工作区实际执行刚才的取数计划，完成写作并生成报告。缺少必需信息时请向用户说明。`, reason: 'collection_required' }
    : null),
}

export type WechatRunOptions = {
  requestText: string
  /* 缺省由本次运行生成。任务 Worker 传入已登记到任务库的 runId，容器标签与任务尝试一一对应 */
  runId?: string
  store?: string
  limits?: RunOptions['limits']
  gatewayLimits?: RunOptions['gatewayLimits']
  socketPath?: string
  /* 调用方撤销本次执行：立即吊销网关授权，停止并回收沙箱，不保留阶段成果 */
  signal?: AbortSignal
  /* 阶段与工具进度：只有阶段名、计数和工具名，没有工具输出与消息正文 */
  onProgress?: (update: RunProgress) => void
  /* 暂停：requested 返回 true 时，在声明指定的安全点让 Pi 停下并保存检查点。owner 把检查点绑定到任务与这次尝试 */
  pause?: { requested: () => boolean; owner: { ownerId: string; taskId: string; attemptId: string } }
  /* 续跑：从检查点开始，沿用原回合输入（startedAt 不变），网关不再放行任何取数 */
  resume?: { checkpoint: CheckpointRef; owner: { ownerId: string; taskId: string; attemptId: string }; turn: string }
}

export type WechatRunResult = RunResult
export type WechatProgress = RunProgress
export type WechatOutcome = RunOutcome

/* 直接运行一次公众号报告：按登记装配后交给通用执行器 */
export async function runWechatReport(options: WechatRunOptions): Promise<WechatRunResult> {
  const spec = (await loadSkillRegistry()).get('wechat-report')
  if (!spec) throw new Error('没有登记 wechat-report 技能')
  if (!reportTurnIntent(options.requestText.trim(), false, []).enabled) throw new Error('这段话没有被识别为一次报告请求')
  const { pause, resume, ...rest } = options
  return runSkill({
    ...rest,
    spec,
    owner: pause?.owner ?? resume?.owner,
    pause: pause ? { requested: pause.requested } : undefined,
    /* 续跑只用任务库里的东西：检查点引用和原回合输入，不依赖上一次运行的目录 */
    resume: resume ? { checkpoint: resume.checkpoint, inputs: { 'report-turn.json': `${resume.turn.trim()}\n` } } : undefined,
  })
}

export { CHECKPOINT_TARGET, DEFAULT_STORE }

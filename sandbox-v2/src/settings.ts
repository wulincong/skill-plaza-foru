/* 读取广场在现网使用的模型设置：youcai 上游地址与思考档位。
   只读打开管理后台的配置库，只取这几个设置项，不读取密钥表，也不输出任何取值之外的敏感内容。 */

import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { SandboxError } from './errors.ts'

export interface ModelSettings {
  /** youcai 服务的基址，不含 /chat/completions */
  endpoint: string
  endpointSource: 'admin' | 'environment'
  /** 会话的全局思考档位：管理后台的全局档位，其次环境变量，缺省 medium */
  thinking: string
  /** 报告专用档位优先于全局档位；公众号报告用它 */
  reportThinking: string
  /** 数据就绪后写作阶段的档位，与现网一致默认关闭 */
  actionThinking: string
}

export type ReportModelSettings = Omit<ModelSettings, 'thinking' | 'reportThinking'> & { thinking: string }

const LEVELS = new Set(['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'])
const level = (value: unknown): string | undefined => (typeof value === 'string' && LEVELS.has(value.trim()) ? value.trim() : undefined)

async function storedSettings(env: Record<string, string | undefined>): Promise<Record<string, unknown>> {
  const file = join(env.ADMIN_STATE_DIR || join(homedir(), '.local/state/skill-plaza/admin'), 'control.sqlite')
  if (!existsSync(file)) return {}
  const { DatabaseSync } = await import('node:sqlite')
  // 只读连接不会改动现网配置库
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const row = db.prepare('SELECT data FROM configuration WHERE id = 1').get() as { data?: string } | undefined
    if (!row?.data) return {}
    return (JSON.parse(row.data) as { settings?: Record<string, unknown> }).settings ?? {}
  } catch {
    return {}
  } finally {
    db.close()
  }
}

export async function readModelSettings(env: Record<string, string | undefined> = process.env): Promise<ModelSettings> {
  const stored = await storedSettings(env)
  const configured = typeof stored.youcaiEndpoint === 'string' ? stored.youcaiEndpoint.trim() : ''
  const fromEnvironment = (env.YOUCAI_BASE_URL ?? '').trim()
  const endpoint = (configured || fromEnvironment).replace(/\/+$/, '')
  const parsed = /^https?:\/\//.test(endpoint) ? new URL(endpoint) : null
  if (!parsed || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new SandboxError('INVALID_SPEC', '没有可用的 youcai 服务地址：请先在管理后台配置，或设置 YOUCAI_BASE_URL')
  }
  const thinking = level(stored.thinking) || level(env.PI_THINKING) || 'medium'
  return {
    endpoint,
    endpointSource: configured ? 'admin' : 'environment',
    thinking,
    reportThinking: level(stored.reportThinking) || thinking,
    actionThinking: level(env.WECHAT_REPORT_ACTION_THINKING) || 'off',
  }
}

/* 公众号报告沿用的入口：思考档位取报告专用档位 */
export async function readReportModelSettings(env: Record<string, string | undefined> = process.env): Promise<ReportModelSettings> {
  const { reportThinking, ...rest } = await readModelSettings(env)
  return { ...rest, thinking: reportThinking }
}

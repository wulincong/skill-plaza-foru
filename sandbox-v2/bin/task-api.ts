#!/usr/bin/env node
/* 任务 API 的进程入口：本机内部接口，只监听回环地址，公开访问默认关闭。
     node sandbox-v2/bin/task-api.ts
   PLAZA_TASK_STATE_DIR          任务库与私有成品的根目录，须为 0700；缺省 ~/.local/state/plaza-sandbox-v2/queue
   PLAZA_TASK_API_PORT           监听端口，缺省 8790
   PLAZA_TASK_ALLOWED_ORIGINS    允许发起请求的浏览器来源（逗号分隔）；缺省为空，即拒绝所有带 Origin 的请求
   PLAZA_TASK_TEST_IDENTITIES    测试身份文件，只在与显式的 PLAZA_TASK_STATE_DIR 同时出现时生效
   PLAZA_ENV、PLAZA_AUTH_APP_ID、PLAZA_AUTH_PLATFORM_URL、PLAZA_AUTH_GATEWAY_URL、PLAZA_AUTH_CENTER_URL
                                 与广场登录相同的平台配置 */

import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { parseEnv } from 'node:util'
import { join } from 'node:path'
import { errorMessage } from '../src/errors.ts'
import { createTestIdentity, createUnifiedIdentity, readTestIdentities } from '../src/identity.ts'
import { DEFAULT_API_PORT, startTaskApi } from '../src/task-api.ts'
import { TaskStore } from '../src/task-store.ts'

export const DEFAULT_STATE_DIR = join(homedir(), '.local/state/plaza-sandbox-v2/queue')

export function resolveStateDir(env: Record<string, string | undefined> = process.env): string {
  return env.PLAZA_TASK_STATE_DIR?.trim() || DEFAULT_STATE_DIR
}

export async function identitySettings(env = process.env, file = new URL('../../web/.env', import.meta.url)) {
  let shared: Record<string, string | undefined> = {}
  try { shared = parseEnv(await readFile(file, 'utf8')) }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  const environment = env.PLAZA_ENV ?? shared.PLAZA_ENV
  if (env.PLAZA_ENV && env.PLAZA_ENV !== (shared.PLAZA_ENV || 'prod')) shared = {}
  return {
    env: environment,
    appId: env.PLAZA_AUTH_APP_ID ?? shared.PLAZA_AUTH_APP_ID,
    platformUrl: env.PLAZA_AUTH_PLATFORM_URL ?? shared.PLAZA_AUTH_PLATFORM_URL,
    gatewayUrl: env.PLAZA_AUTH_GATEWAY_URL ?? shared.PLAZA_AUTH_GATEWAY_URL,
  }
}

async function main(): Promise<number> {
  process.umask(0o077)
  const stateDir = resolveStateDir()
  const store = TaskStore.open(stateDir)
  const sources = []
  if (process.env.PLAZA_TASK_TEST_IDENTITIES) {
    /* 测试身份与正式身份分开：不允许出现在默认的状态目录里 */
    if (!process.env.PLAZA_TASK_STATE_DIR?.trim()) {
      store.close()
      console.error('测试身份只能配合显式的 PLAZA_TASK_STATE_DIR 使用')
      return 2
    }
    sources.push(createTestIdentity(await readTestIdentities(process.env.PLAZA_TASK_TEST_IDENTITIES)))
  }
  sources.push(createUnifiedIdentity(await identitySettings()))
  const allowedOrigins = (process.env.PLAZA_TASK_ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean)
  const invitedOwners = process.env.PLAZA_TASK_INVITED_OWNERS?.split(',').map(value => value.trim()).filter(Boolean)
  const port = Number(process.env.PLAZA_TASK_API_PORT) || DEFAULT_API_PORT
  const api = await startTaskApi({ store, sources, deliveriesDir: join(stateDir, 'deliveries'), allowedOrigins, invitedOwners, port })
  console.log(`沙箱任务 API：${api.url}；身份来源：${sources.map((source) => source.name).join('、')}；允许的浏览器来源：${allowedOrigins.join('、') || '无'}`)

  let closing = false
  const close = async () => {
    if (closing) return
    closing = true
    await api.close()
    store.close()
  }
  process.once('SIGINT', () => void close())
  process.once('SIGTERM', () => void close())
  return 0
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    (code) => {
      process.exitCode = code
    },
    (error) => {
      process.exitCode = 1
      console.error(errorMessage(error))
    },
  )
}

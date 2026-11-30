/* 任务 API 的身份来源：所有者只来自受信渠道给出的稳定账号标识。
   请求正文、查询串和路径里出现的任何所有者字段都不参与判定。

   - 统一登录：用广场登录同一个受信平台客户端核对令牌并取回资料，账号标识按环境分命名空间，
     测试环境与正式环境的身份互不相通；标识为空时不建立归属。
   - 测试身份：只在显式配置时存在，供验收脚本使用，命名空间与统一登录分开。 */

import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { authCookieName, createPlatformClient, type PlatformProfile } from '../../web/server/lib/unifiedAuth.ts'

export interface Identity {
  ownerId: string
  source: 'unified' | 'test'
  label: string
}

/* ok=false 且 reason=unavailable 表示受信上游暂时不可用，不同于未登录 */
export type Identification = { ok: true; identity: Identity } | { ok: false; reason: 'unauthenticated' | 'unavailable' }

export interface IdentitySource {
  readonly name: string
  /* 该来源认可的登录 Cookie 名；没有则只认 Authorization 里的令牌 */
  readonly cookieName?: string
  /* 返回 null 表示这个来源不认识该凭据，交给下一个来源 */
  resolve(token: string): Promise<Identification | null>
}

/* 平台侧表示未登录的业务码，与 unifiedAuth 的判定一致 */
const UNAUTHORIZED_CODES = [99, 301, 302, 303, 304, 305]

const digest = (token: string) => createHash('sha256').update(token).digest('hex')

/* 上游返回的账号标识必须是稳定、非空、不含空白或控制字符的字符串，否则不建立归属 */
export function validAccountId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[^\s\x00-\x1f\x7f]+$/.test(id)
}

/* 令牌只从 Authorization: Bearer 或指定名字的登录 Cookie 读取。
   浏览器把广场登录 Cookie 限定在 /api/auth 路径，任务接口也在这个路径下，所以同一份 Cookie 直接可用；
   只接受配置环境对应的那一个 Cookie，另一个环境的 Cookie 不参与。 */
export function tokenOf(req: IncomingMessage, cookieNames: readonly string[] = []): string | null {
  const header = req.headers.authorization
  if (typeof header === 'string') {
    const match = /^Bearer ([^\s,;]{1,3000})$/.exec(header.trim())
    return match ? match[1] : null
  }
  for (const cookieName of cookieNames) {
    for (const part of (Array.isArray(req.headers.cookie) ? req.headers.cookie.join(';') : req.headers.cookie || '').split(';')) {
      const piece = part.trim()
      if (!piece.startsWith(`${cookieName}=`)) continue
      try {
        const value = decodeURIComponent(piece.slice(cookieName.length + 1))
        return value && value.length <= 3000 ? value : null
      } catch {
        return null
      }
    }
  }
  return null
}

export async function identify(token: string, sources: readonly IdentitySource[]): Promise<Identification> {
  for (const source of sources) {
    const result = await source.resolve(token)
    if (result) return result
  }
  return { ok: false, reason: 'unauthenticated' }
}

export type PlatformOptions = Parameters<typeof createPlatformClient>[0]

export function createUnifiedIdentity(options: PlatformOptions): IdentitySource {
  const client = createPlatformClient(options)
  return {
    name: 'unified',
    cookieName: authCookieName(client.test),
    async resolve(token) {
      let who: PlatformProfile
      try {
        who = await client.profile(token)
      } catch (error) {
        const failure = error as { message?: string; status?: number; code?: number }
        const rejected = failure.status === 401 || UNAUTHORIZED_CODES.includes(Number(failure.code))
        return { ok: false, reason: rejected ? 'unauthenticated' : 'unavailable' }
      }
      if (!validAccountId(who.id)) return { ok: false, reason: 'unauthenticated' }
      return { ok: true, identity: { ownerId: `unified:${client.test ? 'test' : 'prod'}:${who.id}`, source: 'unified', label: who.nickname } }
    },
  }
}

/* 名称到令牌的映射；ownerId 固定在 test 命名空间下，与统一登录的身份不会重合 */
export function createTestIdentity(tokens: Record<string, string>): IdentitySource {
  const owners = new Map<string, string>()
  for (const [name, token] of Object.entries(tokens)) {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(name) || typeof token !== 'string' || !/^[a-f0-9]{32,128}$/.test(token)) {
      throw new Error('测试身份文件格式无效：名称为 1–40 位字母、数字、下划线或连字符，令牌为 32–128 位十六进制')
    }
    owners.set(digest(token), `test:${name}`)
  }
  return {
    name: 'test',
    async resolve(token) {
      const ownerId = owners.get(digest(token))
      return ownerId ? { ok: true, identity: { ownerId, source: 'test', label: ownerId.slice(5) } } : null
    },
  }
}

export async function readTestIdentities(file: string): Promise<Record<string, string>> {
  let parsed: unknown
  try {
    parsed = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    throw new Error('测试身份文件无法读取或不是合法 JSON')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Object.keys(parsed).length) throw new Error('测试身份文件必须是非空的名称到令牌对象')
  return parsed as Record<string, string>
}

import { accountScope } from './browserHistory.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { AUTH_COOKIE_NAMES, readAuthCookie } from '../../shared/authCookies.ts'

interface Options {
  env?: string
  appId?: string
  platformUrl?: string
  gatewayUrl?: string
  centerUrl?: string
  originAllowed: (origin: string) => boolean
  fetch?: typeof fetch
  onProfile?: (profile: PlatformProfile) => void
}

class AuthFailure extends Error {
  readonly status?: number
  readonly code?: number

  constructor(reason: string, status?: number, code?: number) {
    super(reason)
    this.status = status
    this.code = code
  }
}

export interface PlatformProfile { id: string; nickname: string; phone: string; avatar: string }

/* 旧版广场 Cookie 名，仅用于退出时清理历史凭据 */
export function authCookieName(test: boolean): string {
  return `plaza_auth_${test ? 'test' : 'prod'}`
}

/* 广场后端访问平台受信接口的最小客户端：换票与用户资料。
   登录入口和沙箱任务 API 共用同一份环境配置与判定，账号标识只从这里产生。 */
export function createPlatformClient(options: Pick<Options, 'env' | 'appId' | 'platformUrl' | 'gatewayUrl' | 'fetch' | 'onProfile'>) {
  const test = options.env === 'test'
  const appId = options.appId || (test ? '3f363349005111ef808d0242ac110006' : 'dc8d609d021711ef8e910242ac120010')
  const platform = (options.platformUrl || (test ? 'http://192.168.8.2:19000' : 'http://192.168.8.1:18800')).replace(/\/$/, '')
  const gateway = (options.gatewayUrl || `${platform}/gateway`).replace(/\/$/, '')
  const upstream = options.fetch || fetch
  async function request(url: string, token?: string, body?: unknown) {
    let response: Response
    try {
      response = await upstream(url, {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15_000),
        headers: { ...(token ? { token: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
    } catch (error) {
      throw new AuthFailure(error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network')
    }
    if (response.status === 401) throw new AuthFailure('unauthorized', response.status)
    // Preserve integer platform IDs beyond Number.MAX_SAFE_INTEGER verbatim.
    const data = await response.text().then(text => JSON.parse(text,
      (key: string, value: unknown, context?: { source?: string }) =>
        (key === 'id' || key === 'userId') && typeof value === 'number' && /^\d+$/.test(context?.source ?? '')
          ? context!.source : value)).catch(() => null)
    if (!data || typeof data !== 'object') throw new AuthFailure('invalid-response', response.status)
    const code = Number.isSafeInteger(data.code) ? data.code as number : undefined
    if (code !== undefined && [99, 301, 302, 303, 304, 305].includes(code)) throw new AuthFailure('unauthorized', response.status, code)
    if (!response.ok || (code !== 0 && code !== 200)) throw new AuthFailure('upstream-rejected', response.status, code)
    return data.data
  }
  async function profile(token: string): Promise<PlatformProfile> {
    const data = await request(`${gateway}/user/auth/users/view`, token)
    if (!data || typeof data !== 'object') throw new AuthFailure('invalid-profile')
    const id = data.id ?? data.userId
    if (!(typeof id === 'string' && /^[^\s\x00-\x1f\x7f]{1,128}$/.test(id)) && !Number.isSafeInteger(id)) {
      throw new AuthFailure('unauthorized', 401)
    }
    const user = { id: String(id), nickname: String(data.nickname || data.realName || '用户'), phone: String(data.phone || data.mobile || ''), avatar: typeof data.userHead === 'string' && /^https?:\/\//.test(data.userHead) ? data.userHead : '' }
    options.onProfile?.(user)
    return user
  }
  return { test, appId, platform, request, profile }
}

export function createUnifiedAuth(options: Options) {
  const { test, appId, platform, request, profile } = createPlatformClient(options)
  const centerUrl = (options.centerUrl || 'https://login.tringai.cn').replace(/\/$/, '')
  const clearShared = AUTH_COOKIE_NAMES.map(name => `${name}=; Path=/; SameSite=Lax; Max-Age=0`)
  const legacyNames = [authCookieName(true), authCookieName(false)]
  const clearLegacy = legacyNames.flatMap(name => [name, `${name}_transaction`])
    .map(name => `${name}=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0`)

  function json(res: ServerResponse, status: number, data: unknown) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data))
  }

  function validOrigin(raw: string, req: IncomingMessage) {
    try {
      const url = new URL(raw)
      const fetchSite = req.headers['sec-fetch-site']
      const forwardedProto = req.headers['x-forwarded-proto']
      const protocol = forwardedProto === 'https' ? 'https:' : 'http:'
      return /^https?:$/.test(url.protocol) && url.origin === raw && url.host === req.headers.host?.toLowerCase()
        && (fetchSite === undefined || fetchSite === 'same-origin')
        && (url.protocol === protocol || (forwardedProto === undefined && fetchSite === 'same-origin'))
        && options.originAllowed(raw)
    } catch { return false }
  }

  async function exchange(req: IncomingMessage, res: ServerResponse) {
    if (!validOrigin(req.headers.origin || '', req)) {
      json(res, 403, { error: '请求未获准访问' }); return
    }
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      json(res, 415, { error: '仅接受 JSON 请求' }); return
    }
    const chunks: Buffer[] = []
    let size = 0
    let code: unknown
    try {
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length
        if (size > 16_384) {
          req.resume()
          json(res, 413, { error: '请求内容过大' }); return
        }
        chunks.push(chunk)
      }
      code = JSON.parse(Buffer.concat(chunks).toString('utf8'))?.code
    } catch {
      json(res, 400, { error: '登录票据无效' }); return
    }
    if (typeof code !== 'string' || !code.trim() || code.length > 4096) {
      json(res, 400, { error: '登录票据无效' }); return
    }

    try {
      const data = await request(`${platform}/api/oauth/anno/unionLogin`, undefined, { code, skipLoginCache: true })
      if (typeof data?.token !== 'string' || !data.token.trim() || data.token.length > 3000) throw new AuthFailure('invalid-token')
      json(res, 200, { token: data.token })
    } catch (error) {
      const failure = error instanceof AuthFailure ? error : new AuthFailure('unexpected')
      console.warn('[plaza-auth] exchange failed', { reason: failure.message, status: failure.status, code: failure.code })
      const rejected = failure.message === 'unauthorized' || (failure.message === 'upstream-rejected'
        && failure.status !== undefined && failure.status < 500 && failure.status !== 429)
      json(res, rejected ? 400 : 502, { error: rejected ? '登录票据无效' : '登录服务暂不可用，请稍后重试' })
    }
  }

  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    const url = new URL(req.url || '/', 'http://localhost')
    const action = url.pathname.slice('/api/auth/'.length)
    try {
      if (action === 'config' && req.method === 'GET') {
        json(res, 200, { appId, centerUrl }); return
      }
      if (action === 'exchange' && req.method === 'POST') {
        await exchange(req, res); return
      }
      if (action === 'me' && req.method === 'GET') {
        const token = readAuthCookie(req.headers.cookie || '')
        if (!token) { json(res, 401, { error: '尚未登录' }); return }
        try {
          const user = await profile(token)
          json(res, 200, { user, scope: accountScope(`unified:${test ? 'test' : 'prod'}:${user.id}`) })
        }
        catch (error) {
          if (error instanceof AuthFailure && error.message === 'unauthorized') {
            res.setHeader('Set-Cookie', clearShared); json(res, 401, { error: '登录已过期' })
          } else json(res, 502, { error: '暂时无法获取用户信息，请稍后刷新' })
        }
        return
      }
      if (action === 'logout' && req.method === 'POST') {
        const origin = req.headers.origin || ''
        if (!validOrigin(origin, req) || req.headers['x-plaza-auth'] !== '1') { json(res, 403, { error: '请求未获准访问' }); return }
        const target = new URL(`${centerUrl}/logout`)
        target.searchParams.set('redirect_url', `${origin}/`)
        res.setHeader('Set-Cookie', [...clearShared, ...clearLegacy])
        json(res, 200, { url: target.href }); return
      }
      json(res, 404, { error: '接口不存在' })
    } catch { json(res, 502, { error: '登录服务暂不可用，请稍后重试' }) }
  }
}

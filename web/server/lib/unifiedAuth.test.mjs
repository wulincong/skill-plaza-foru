import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createUnifiedAuth } from './unifiedAuth.ts'

async function setup(t, options = {}) {
  let origin
  const handler = createUnifiedAuth({ originAllowed: value => value === origin, ...options })
  const server = createServer((req, res) => { void handler(req, res) })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${server.address().port}`
  t.after(() => new Promise(resolve => server.close(resolve)))
  return { origin, base: `${origin}/api/auth` }
}

function exchange(base, origin, body, headers = {}) {
  return fetch(`${base}/exchange`, {
    method: 'POST', body,
    headers: { ...(origin ? { origin } : {}), 'content-type': 'application/json', ...headers },
  })
}

function assertExpired(cookies, expected) {
  assert.equal(cookies.length, Object.keys(expected).length)
  for (const [name, path] of Object.entries(expected)) {
    const cookie = cookies.find(value => value.startsWith(`${name}=;`))
    assert.ok(cookie, name)
    assert.ok(cookie.split('; ').includes(`Path=${path}`))
    assert.match(cookie, /Max-Age=0/)
    if (path === '/') assert.doesNotMatch(cookie, /HttpOnly/)
  }
}

const shared = { TOKEN: '/', TOKEN_ROLE_GROUP_COLLEGE: '/' }

test('config 返回当前环境的公开 SSO 配置', async t => {
  for (const [options, expected] of [
    [{ env: 'test' }, { appId: '3f363349005111ef808d0242ac110006', centerUrl: 'https://login.tringai.cn' }],
    [{}, { appId: 'dc8d609d021711ef8e910242ac120010', centerUrl: 'https://login.tringai.cn' }],
    [{ appId: 'override', centerUrl: 'https://sso.example/' }, { appId: 'override', centerUrl: 'https://sso.example' }],
  ]) {
    const { base } = await setup(t, options)
    const response = await fetch(`${base}/config`)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), expected)
  }
})

test('exchange 经平台换票，只返回 token 并移除旧登录端点', async t => {
  const calls = []
  const { base, origin } = await setup(t, { env: 'test', fetch: async (url, options) => {
    calls.push([url, JSON.parse(options.body)])
    return Response.json({ code: 0, data: { token: 'real-token', extra: 'hidden' } })
  } })
  const response = await exchange(base, origin, JSON.stringify({ code: 'one-use-ticket' }))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('set-cookie'), null)
  assert.deepEqual(await response.json(), { token: 'real-token' })
  assert.deepEqual(calls, [['http://192.168.8.2:19000/api/oauth/anno/unionLogin', { code: 'one-use-ticket', skipLoginCache: true }]])
  for (const action of ['login', 'callback']) assert.equal((await fetch(`${base}/${action}`)).status, 404)
})

test('exchange 拒绝跨源、白名单拒绝和无效输入，上游失败不写入 cookie', async t => {
  let calls = 0
  let unavailable = false
  const { origin, base } = await setup(t, { fetch: async () => {
    calls++
    if (unavailable) throw new TypeError('network failure')
    return Response.json({ code: -10 })
  } })
  const valid = JSON.stringify({ code: 'ticket' })
  for (const source of [undefined, 'null', 'https://evil.test', `https://${new URL(origin).host}`, 'http://127.0.0.1:9']) {
    assert.equal((await exchange(base, source, valid)).status, 403)
  }
  assert.equal((await exchange(base, origin, valid, { 'sec-fetch-site': 'same-site' })).status, 403)
  const blocked = await setup(t, { originAllowed: () => false })
  assert.equal((await exchange(blocked.base, blocked.origin, valid)).status, 403)
  for (const body of ['{', 'null', '{"code":" "}', '{"code":42}', JSON.stringify({ code: 'a'.repeat(4097) })]) {
    assert.equal((await exchange(base, origin, body)).status, 400)
  }
  assert.equal((await exchange(base, origin, JSON.stringify({ code: 'a'.repeat(17_000) }))).status, 413)
  assert.equal((await exchange(base, origin, valid, { 'content-type': 'text/plain' })).status, 415)
  assert.equal(calls, 0)
  const response = await exchange(base, origin, valid)
  assert.equal(response.status, 400)
  assert.equal(response.headers.get('set-cookie'), null)
  assert.equal(calls, 1)
  unavailable = true
  const broken = await exchange(base, origin, valid)
  assert.equal(broken.status, 502)
  assert.equal(broken.headers.get('set-cookie'), null)
  assert.equal(calls, 2)
})

test('me 优先 TOKEN，缺失时回退角色组，明确失效才清理两枚 Cookie', async t => {
  const tokens = []
  let mode = 'success'
  const { base } = await setup(t, { fetch: async (_url, options) => {
    tokens.push(options.headers.token)
    if (mode === 'network') throw new Error('unavailable')
    if (mode === 'http401') return new Response(null, { status: 401 })
    if (mode === 'expired') return Response.json({ code: 301 })
    return Response.json({ code: 200, data: { id: 'u1', nickname: '张老师' } })
  } })
  const me = cookie => fetch(`${base}/me`, { headers: { cookie } })
  assert.equal((await me('plaza_auth_test=old')).status, 401)
  const primary = await me('TOKEN_ROLE_GROUP_COLLEGE=college; TOKEN=primary')
  assert.equal(primary.status, 200)
  assert.equal((await primary.json()).user.nickname, '张老师')
  assert.equal((await me('TOKEN=%FF; TOKEN_ROLE_GROUP_COLLEGE=college')).status, 200)
  assert.deepEqual(tokens, ['Bearer primary', 'Bearer college'])
  mode = 'network'
  const unavailable = await me('TOKEN=primary')
  assert.equal(unavailable.status, 502)
  assert.equal(unavailable.headers.get('set-cookie'), null)
  for (mode of ['expired', 'http401']) {
    const expired = await me('TOKEN=primary')
    assert.equal(expired.status, 401)
    assertExpired(expired.headers.getSetCookie(), shared)
  }
})

test('logout 核对来源并清理新旧 Cookie，返回中心退出地址', async t => {
  const { base, origin } = await setup(t)
  assert.equal((await fetch(`${base}/logout`, { method: 'POST', headers: { origin } })).status, 403)
  const response = await fetch(`${base}/logout`, { method: 'POST', headers: { origin, 'x-plaza-auth': '1' } })
  assert.equal(response.status, 200)
  assertExpired(response.headers.getSetCookie(), {
    ...shared,
    plaza_auth_test: '/api/auth',
    plaza_auth_prod: '/api/auth',
    plaza_auth_test_transaction: '/api/auth',
    plaza_auth_prod_transaction: '/api/auth',
  })
  const target = new URL((await response.json()).url)
  assert.equal(target.origin + target.pathname, 'https://login.tringai.cn/logout')
  assert.equal(target.searchParams.get('redirect_url'), `${origin}/`)
})

test('相邻 19 位平台账号 ID 保留原始整数精度，账号和环境各有独立归属', async t => {
  const upstream = async (_url, options) => new Response('{"code":200,"data":{"id":'+options.headers.token.slice(7)+'}}')
  const prod = await setup(t,{env:'prod',fetch:upstream})
  const testSite = await setup(t,{env:'test',fetch:upstream})
  const me = async (site,id) => (await fetch(site.base+'/me',{headers:{cookie:'TOKEN='+id}})).json()
  const a = await me(prod,'1234567891234567890')
  const b = await me(prod,'1234567891234567891')
  assert.equal(a.user.id,'1234567891234567890')
  assert.equal(b.user.id,'1234567891234567891')
  assert.notEqual(a.scope,b.scope)
  assert.notEqual(a.scope,(await me(testSite,a.user.id)).scope)
  assert.equal(a.scope,(await me(prod,a.user.id)).scope)
})

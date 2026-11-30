import assert from 'node:assert/strict'
import { request as httpRequest } from 'node:http'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { identitySettings } from '../bin/task-api.ts'
import { join } from 'node:path'
import test from 'node:test'
import { handleDelivery } from '../../web/server/lib/delivery.ts'
import { createTaskApiProxy } from '../../web/server/lib/taskApiProxy.ts'
import { createUnifiedAuth } from '../../web/server/lib/unifiedAuth.ts'
import { API_PREFIX, startTaskApi } from '../src/task-api.ts'
import { createTestIdentity, createUnifiedIdentity } from '../src/identity.ts'
import { TaskStore } from '../src/task-store.ts'

const TEXT = '广东省人工智能产业人才需求，供高职院校专业负责人阅读'
const TOKEN_A = 'a'.repeat(64)
const TOKEN_B = 'b'.repeat(64)
const as = (token) => ({ authorization: `Bearer ${token}` })
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

/* 原样发 HTTP：保留 Cookie 与原始响应头 */
function fetch(url, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest(url, { method, headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) } }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const raw = Buffer.concat(chunks)
        resolve({ status: res.statusCode, headers: res.headers, raw, async json() { return JSON.parse(raw.toString('utf8')) }, text: raw.toString('utf8') })
      })
      res.on('error', reject)
    })
    req.on('error', reject)
    req.end(body)
  })
}

/* 增量读取一条事件流：按帧解析出事件，等到满足条件或流结束 */
function openStream(url, headers) {
  const events = []
  const state = { events, ended: false, status: 0, headers: {} }
  let wake = () => {}
  const notify = () => wake()
  const req = httpRequest(url, { headers }, (res) => {
    state.status = res.statusCode
    state.headers = res.headers
    let text = ''
    res.setEncoding('utf8')
    res.on('data', (chunk) => {
      text += chunk
      let index
      while ((index = text.indexOf('\n\n')) >= 0) {
        const frame = text.slice(0, index)
        text = text.slice(index + 2)
        const event = {}
        for (const line of frame.split('\n')) {
          if (line.startsWith('id: ')) event.id = Number(line.slice(4))
          else if (line.startsWith('event: ')) event.event = line.slice(7)
          else if (line.startsWith('data: ')) event.data = JSON.parse(line.slice(6))
        }
        if (event.event) events.push(event)
      }
      notify()
    })
    res.on('end', () => {
      state.ended = true
      notify()
    })
    res.on('error', () => {
      state.ended = true
      notify()
    })
  })
  req.on('error', () => {
    state.ended = true
    notify()
  })
  req.end()
  /* 直接在 state 上挂方法：status、headers、ended 稍后才会被赋值 */
  return Object.assign(state, {
    /* 返回是否等到；超时或流提前结束都返回 false */
    async until(predicate, timeoutMs = 5000) {
      const deadline = Date.now() + timeoutMs
      while (!predicate(events, state) && !state.ended && Date.now() < deadline) {
        await new Promise((resolve) => {
          wake = () => {
            clearTimeout(timer)
            resolve()
          }
          const timer = setTimeout(resolve, 20)
        })
      }
      return predicate(events, state)
    },
    close() {
      req.destroy()
    },
  })
}

async function setup(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-task-api-'))
  const store = TaskStore.open(dir)
  const sources = [...(options.testIdentities === false ? [] : [createTestIdentity({ A: TOKEN_A, B: TOKEN_B })]), ...(options.sources ?? [])]
  const api = await startTaskApi({ store, sources, deliveriesDir: join(dir, 'deliveries'), allowedOrigins: options.allowedOrigins, invitedOwners: options.invitedOwners, port: 0, pollMs: 20 })
  t.after(async () => {
    await api.close()
    store.close()
    await rm(dir, { recursive: true, force: true })
  })
  return { store, api, base: `http://127.0.0.1:${api.port}${API_PREFIX}`, dir }
}

async function fakeDelivery(dir) {
  const id = '0123456789abcdef0123456789abcdef'
  const root = join(dir, 'deliveries', id)
  await mkdir(join(root, 'web/0/assets'), { recursive: true })
  await mkdir(join(root, 'files'), { recursive: true })
  await writeFile(join(root, 'web/0/index.html'), '<!doctype html><html><body style="margin:0"><img src="assets/page_01.png"></body></html>')
  await writeFile(join(root, 'web/0/assets/page_01.png'), Buffer.from('89504e470d0a1a0a', 'hex'))
  await writeFile(join(root, 'files/0.zip'), 'zip-bytes')
  await writeFile(join(root, 'metadata.json'), JSON.stringify({
    web: [{ name: '报告', entry: 'index.html', paths: ['assets/page_01.png', 'index.html'] }],
    files: [{ name: '交付包', stored: '0.zip', filename: '交付包.zip' }],
  }))
  return id
}

/* 直接在任务库里把一个任务推进到已交付，成品用上面的固定目录 */
function fakeResult(id) {
  return {
    outcome: 'delivered', phase: 'collected', errors: [],
    image: { id: 'sha256:0'.repeat(0) + 'sha256:' + '0'.repeat(64), tag: 'plaza-sandbox-wechat:0.87.1', piVersion: '0.87.1' },
    model: { provider: 'youcai', modelId: 'youcai', endpointSource: 'admin', thinking: 'medium', actionThinking: 'off' },
    sandbox: { containerId: 'c'.repeat(64), runtime: 'runsc', user: '65532:65532', readonlyRootfs: true, networks: ['none'], mounts: ['volume:w→/work:rw'], shmBytes: 268435456 },
    attestation: { uid: '65532', kernel: '4.19.0-gvisor', nodeVersion: '22.23.5' },
    turn: { toolCalls: 19, failedToolCalls: 4, toolsByName: { bash: 4 }, finalText: '报告已生成' },
    gateway: { modelRequests: 19, talentQueries: 1, rejected: 0 },
    delivery: { id, bytes: 100, files: 3, web: 1, downloads: 1 },
    timingsMs: { turn: 1000 },
  }
}

async function deliver(store, dir) {
  const id = await fakeDelivery(dir)
  store.acquireLease({ workerId: 'w', pid: process.pid })
  const claimed = store.claimNext({ workerId: 'w', globalSlots: 2, userSlots: 1 })
  store.finish({ taskId: claimed.id, attemptId: claimed.attemptId, workerId: 'w', status: 'succeeded', result: fakeResult(id) })
  store.releaseLease('w')
  return claimed
}

test('没有身份的请求一律 401；客户端不能指定所有者；输入不合法时在提交处拒绝', async (t) => {
  const { store, base } = await setup(t)
  assert.equal((await fetch(`${base}/tasks`)).status, 401)
  assert.equal((await fetch(`${base}/tasks`, { method: 'POST', headers: as('c'.repeat(64)), body: JSON.stringify({ requestText: TEXT }) })).status, 401)
  assert.equal((await fetch(`${base}/health`)).status, 200)
  assert.equal((await fetch(`${base}/tasks`, { method: 'POST', headers: { ...as(TOKEN_A), origin: 'https://evil.example' }, body: JSON.stringify({ requestText: TEXT }) })).status, 403, '缺省拒绝所有带 Origin 的请求')

  for (const body of [{ requestText: TEXT, ownerId: 'test:B' }, { requestText: TEXT, owner: 'test:B' }, { requestText: TEXT, userId: 'x' }, { requestText: TEXT, tenantId: 'x' }, { requestText: TEXT, extra: 1 }, { requestText: 42 }, { requestText: '帮我写一首诗' }, { requestText: TEXT, skill: 'not-registered' }, '{not json', [TEXT]]) {
    const response = await fetch(`${base}/tasks`, { method: 'POST', headers: as(TOKEN_A), body: typeof body === 'string' ? body : JSON.stringify(body) })
    assert.equal(response.status, 400, JSON.stringify(body))
  }
  assert.equal((await fetch(`${base}/nothing`, { headers: as(TOKEN_A) })).status, 404)
  assert.deepEqual(store.counts(), {})
})

test('提交幂等；每个入口都按所有者过滤，别人的任务与不存在的任务同样 404', async (t) => {
  const { base } = await setup(t)
  const created = await fetch(`${base}/tasks`, { method: 'POST', headers: as(TOKEN_A), body: JSON.stringify({ requestText: TEXT, requestId: 'plan-1' }) })
  assert.equal(created.status, 202)
  const task = (await created.json()).task
  assert.equal(task.status, 'queued')
  const replay = await fetch(`${base}/tasks`, { method: 'POST', headers: as(TOKEN_A), body: JSON.stringify({ requestText: TEXT, requestId: 'plan-1' }) })
  assert.equal(replay.status, 200)
  assert.equal((await replay.json()).task.id, task.id)
  assert.equal((await fetch(`${base}/tasks`, { method: 'POST', headers: as(TOKEN_A), body: JSON.stringify({ requestText: `${TEXT}（第二版）`, requestId: 'plan-1' }) })).status, 409)

  /* 所有者自己的事件流在下面单独读：排队中任务的流不会自己结束 */
  assert.equal((await fetch(`${base}/tasks/${task.id}/events`, { headers: as(TOKEN_B) })).status, 404, 'B 订阅事件')
  for (const [method, path] of [['GET', `/tasks/${task.id}`], ['POST', `/tasks/${task.id}/cancel`], ['GET', `/tasks/${task.id}/web/`], ['GET', `/tasks/${task.id}/downloads/0`]]) {
    assert.equal((await fetch(`${base}${path}`, { method, headers: as(TOKEN_B) })).status, 404, `B ${method} ${path}`)
    const own = await fetch(`${base}${path}`, { method, headers: as(TOKEN_A) })
    /* 所有者读得到详情；这个任务还没有成品，所以网页与下载对所有者也是 404，但原因不同 */
    assert.equal(own.status, path.includes('/web/') || path.includes('/downloads/') ? 404 : method === 'POST' ? 202 : 200, `A ${method} ${path}`)
    if (path.includes('/web/') || path.includes('/downloads/')) assert.match((await own.json()).error, /没有可读取的成品/)
  }
  const events = openStream(`${base}/tasks/${task.id}/events`, as(TOKEN_A))
  t.after(() => events.close())
  /* 排队中的任务被直接取消：流补读提交与取消两条事件后结束 */
  assert.equal(await events.until((_list, state) => state.ended), true)
  assert.equal(events.status, 200)
  assert.deepEqual(events.events.map((event) => event.event), ['task.submitted', 'task.cancelled'])
  assert.deepEqual((await (await fetch(`${base}/tasks`, { headers: as(TOKEN_B) })).json()).tasks, [])
  assert.deepEqual((await (await fetch(`${base}/tasks`, { headers: as(TOKEN_A) })).json()).tasks.map((item) => item.id), [task.id])
  assert.equal((await fetch(`${base}/tasks/task-missing`, { headers: as(TOKEN_A) })).status, 404)
})

test('事件先落库再推送：断开后按游标补读，终态后流结束，游标已在终态时重连立即结束', async (t) => {
  const { store, base } = await setup(t)
  const task = (await (await fetch(`${base}/tasks`, { method: 'POST', headers: as(TOKEN_A), body: JSON.stringify({ requestText: TEXT, requestId: 'events' }) })).json()).task
  const path = `${base}/tasks/${task.id}/events`

  const first = openStream(path, as(TOKEN_A))
  t.after(() => first.close())
  assert.equal(await first.until((events) => events.length >= 1), true)
  assert.equal(first.headers['content-type'], 'text/event-stream; charset=utf-8')
  assert.deepEqual(first.events.map((event) => [event.id, event.event]), [[1, 'task.submitted']])
  first.close()

  /* 断开订阅期间任务照常推进：领取并写两条进度 */
  store.acquireLease({ workerId: 'w', pid: process.pid })
  const claimed = store.claimNext({ workerId: 'w', globalSlots: 2, userSlots: 1 })
  assert.equal(claimed.id, task.id)
  store.appendEvent({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w', kind: 'task.phase', payload: { phase: 'turn' } })
  store.appendEvent({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w', kind: 'task.tool', payload: { tool: 'bash', isError: false } })

  /* 仍在执行：订阅后陆续收到进度，流不结束 */
  const live = openStream(`${path}?after=1`, as(TOKEN_A))
  t.after(() => live.close())
  assert.equal(await live.until((events) => events.length >= 3), true)
  assert.deepEqual(live.events.map((event) => [event.id, event.event]), [[2, 'task.claimed'], [3, 'task.phase'], [4, 'task.tool']])
  assert.equal(live.ended, false)
  store.finish({ taskId: task.id, attemptId: claimed.attemptId, workerId: 'w', status: 'failed', error: '模型调用失败' })
  assert.equal(await live.until((_events, state) => state.ended), true)
  assert.equal(live.events.at(-1).event, 'task.failed')
  assert.equal(live.events.at(-1).data.payload.error, '模型调用失败')

  /* 只看第 4 条之后的事件：用 Last-Event-ID 续读 */
  const tail = openStream(path, { ...as(TOKEN_A), 'last-event-id': '4' })
  assert.equal(await tail.until((_events, state) => state.ended), true)
  assert.deepEqual(tail.events.map((event) => event.event), ['task.failed'])
  tail.close()
  /* 游标已经读到终态：重连的流立即结束，不再有事件 */
  const done = openStream(path, { ...as(TOKEN_A), 'last-event-id': '5' })
  assert.equal(await done.until((_events, state) => state.ended), true)
  assert.deepEqual(done.events, [])
  done.close()
  const whole = openStream(path, as(TOKEN_A))
  assert.equal(await whole.until((_events, state) => state.ended), true)
  assert.deepEqual(whole.events.map((event) => event.id), [1, 2, 3, 4, 5])
  whole.close()
  assert.equal((await fetch(path, { headers: { ...as(TOKEN_A), 'last-event-id': '-1' } })).status, 400)
  assert.equal((await fetch(`${path}?after=abc`, { headers: as(TOKEN_A) })).status, 400)
})

test('成品读取：公众号纯图片页用固定的 images-only 策略，下载走任务内编号，别人一律 404', async (t) => {
  const { store, base, dir } = await setup(t)
  const queued = (await (await fetch(`${base}/tasks`, { method: 'POST', headers: as(TOKEN_A), body: JSON.stringify({ requestText: TEXT, requestId: 'dl' }) })).json()).task
  assert.equal((await fetch(`${base}/tasks/${queued.id}/web/`, { headers: as(TOKEN_A) })).status, 404, '没有成品的任务读不到网页')

  const claimed = await deliver(store, dir)
  const root = `${base}/tasks/${claimed.id}`

  const page = await fetch(`${root}/web/`, { headers: as(TOKEN_A) })
  assert.equal(page.status, 200)
  assert.match(page.headers['content-type'], /text\/html/)
  const csp = page.headers['content-security-policy']
  assert.match(csp, /^sandbox allow-same-origin;/)
  assert.doesNotMatch(csp, /allow-scripts/)
  assert.match(csp, /script-src 'none'/)
  assert.match(csp, /img-src 'self'/)
  assert.equal(page.headers['access-control-allow-origin'], undefined, '带登录态的页面不需要跨域放行')
  assert.match(await page.text, /assets\/page_01\.png/)

  const image = await fetch(`${root}/web/assets/page_01.png`, { headers: as(TOKEN_A) })
  assert.equal(image.status, 200)
  assert.equal(image.headers['content-type'], 'image/png')
  assert.match(image.headers['content-security-policy'], /^sandbox allow-same-origin;/)
  assert.equal((await fetch(`${root}/web/index.html`, { headers: as(TOKEN_A) })).status, 200)

  const zip = await fetch(`${root}/downloads/0`, { headers: as(TOKEN_A) })
  assert.equal(zip.status, 200)
  assert.equal(zip.headers['content-type'], 'application/zip')
  assert.match(zip.headers['content-disposition'], /^attachment;/)
  assert.equal(await zip.text, await readFile(join(dir, 'deliveries', '0123456789abcdef0123456789abcdef', 'files/0.zip'), 'utf8'))

  for (const path of ['/web/../metadata.json', '/web/../../files/0.zip', '/web/assets', '/downloads/1', '/downloads/x', '/web/metadata.json']) {
    assert.equal((await fetch(`${root}${path}`, { headers: as(TOKEN_A) })).status, 404, path)
  }
  for (const path of ['/web/', '/web/assets/page_01.png', '/downloads/0']) {
    assert.equal((await fetch(`${root}${path}`, { headers: as(TOKEN_B) })).status, 404, `B ${path}`)
    assert.equal((await fetch(`${root}${path}`)).status, 401, `匿名 ${path}`)
  }
  const detail = (await (await fetch(`${root}`, { headers: as(TOKEN_A) })).json()).task
  assert.equal(detail.result.delivery.webPath, `${API_PREFIX}/tasks/${claimed.id}/web/`, '成品入口是任务内的相对路径，经任何同源代理都成立')
  assert.deepEqual(detail.result.delivery.downloadPaths, [`${API_PREFIX}/tasks/${claimed.id}/downloads/0`])
  assert.equal(detail.result.delivery.id, undefined, '内部成品编号不出现在接口里')
  assert.equal(detail.hasDelivery, true)
})

test('通用交付页保持原策略，策略只接受固定的名字', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-delivery-policy-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const id = await fakeDelivery(dir)
  const { Writable } = await import('node:stream')
  const serve = (policy) => new Promise((resolve, reject) => {
    const headers = {}
    /* 交付读取会把文件流式写入响应，所以用一个可写的假响应接住 */
    const res = new Writable({ write(_chunk, _encoding, callback) { callback() } })
    res.headersSent = false
    res.writeHead = (status, extra) => {
      res.status = status
      for (const [name, value] of Object.entries(extra)) headers[name.toLowerCase()] = value
      res.headersSent = true
    }
    res.on('finish', () => resolve({ status: res.status, headers }))
    res.on('error', reject)
    const req = { url: `/p/${id}/0/index.html`, method: 'GET', headers: { host: 'plaza.test' } }
    try {
      handleDelivery(req, res, join(dir, 'deliveries'), policy)
    } catch (error) {
      res.destroy()
      reject(error)
    }
  })
  const generic = await serve()
  assert.equal(generic.status, 200)
  assert.match(generic.headers['content-security-policy'], /^sandbox allow-scripts;/)
  assert.doesNotMatch(generic.headers['content-security-policy'], /allow-same-origin/)
  assert.equal(generic.headers['access-control-allow-origin'], '*')
  assert.match((await serve('images-only')).headers['content-security-policy'], /^sandbox allow-same-origin;/)
  assert.match((await serve(undefined)).headers['content-security-policy'], /^sandbox allow-scripts;/, '缺省仍是通用策略')
  await assert.rejects(serve('sandbox allow-scripts allow-same-origin'), /policy/)
})

test('浏览器登录路径：任务接口在 /api/auth 下，同一份登录 Cookie 直接可用，只认配置环境的 Cookie', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'plaza-task-browser-'))
  const store = TaskStore.open(dir)
  /* 模拟受信平台：换票返回令牌，资料接口按令牌返回账号 */
  const platform = async (address, init) => {
    let value
    if (address.endsWith('unionLogin')) {
      const ticket = JSON.parse(init.body).code
      if (['ticket-a', 'ticket-b'].includes(ticket)) value = { token: `access-${ticket.at(-1)}` }
    } else if (address.endsWith('/users/view')) {
      const match = /^Bearer access-([ab])$/.exec(init.headers.token ?? '')
      if (match) value = { id: `fixture-${match[1].toUpperCase()}`, nickname: `测试${match[1].toUpperCase()}` }
    }
    return Response.json(value ? { code: 0, data: value } : { code: 301 }, { status: value ? 200 : 401 })
  }
  const { createServer } = await import('node:http')
  let front = ''
  /* 站点入口：与主后端相同的顺序，任务接口的精确映射在通用登录接口之前 */
  let entry = (_req, res) => {
    res.writeHead(503)
    res.end()
  }
  const server = createServer((req, res) => entry(req, res))
  await listen(server)
  front = `http://127.0.0.1:${server.address().port}`
  /* 登录入口与任务 API 用同一份平台配置：两边对同一个令牌的判定一致 */
  const authOptions = { env: 'test', originAllowed: (origin) => origin === front, centerUrl: `${front}/identity-provider`, platformUrl: `${front}/platform`, fetch: platform }
  const unified = createUnifiedIdentity(authOptions)
  const api = await startTaskApi({ store, sources: [unified], deliveriesDir: join(dir, 'deliveries'), allowedOrigins: [front], port: 0, pollMs: 20 })
  const proxy = createTaskApiProxy({ target: `http://127.0.0.1:${api.port}` })
  const auth = createUnifiedAuth(authOptions)
  entry = (req, res) => {
    if (proxy(req, res)) return
    if (req.url?.startsWith('/api/auth/')) {
      void auth(req, res)
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end('<!doctype html><title>广场</title>')
  }
  t.after(async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
    await api.close()
    store.close()
    await rm(dir, { recursive: true, force: true })
  })

  /* 登录事务 → 统一认证中心 → 回调换票；浏览器拿到 Path=/api/auth 的 Cookie */
  const signIn = async (ticket) => {
    const login = await fetch(`${front}/api/auth/login?origin=${front}`)
    assert.equal(login.status, 302)
    const transaction = login.headers['set-cookie'].find((cookie) => cookie.startsWith('plaza_auth_test_transaction=')).split(';')[0]
    const callback = new URL(new URL(login.headers.location).searchParams.get('redirect_url'))
    assert.equal(callback.pathname, '/api/auth/callback')
    const done = await fetch(`${callback.href}&st=${ticket}`, { headers: { cookie: transaction } })
    assert.equal(done.status, 302)
    const cookie = done.headers['set-cookie'].find((item) => item.startsWith('plaza_auth_test='))
    assert.match(cookie, /Path=\/api\/auth; HttpOnly; SameSite=Lax/)
    return cookie.split(';')[0]
  }
  const cookieA = await signIn('ticket-a')
  const cookieB = await signIn('ticket-b')
  assert.notEqual(cookieA, cookieB)
  assert.equal((await (await fetch(`${front}/api/auth/me`, { headers: { cookie: cookieA } })).json()).user.nickname, '测试A')

  /* 浏览器只带 Cookie 访问同源的任务接口 */
  const browser = { cookie: cookieA, origin: front }
  const created = await fetch(`${front}${API_PREFIX}/tasks`, { method: 'POST', headers: browser, body: JSON.stringify({ requestText: TEXT, requestId: 'browser-a' }) })
  assert.equal(created.status, 202)
  const taskA = (await created.json()).task
  assert.equal((await fetch(`${front}${API_PREFIX}/tasks`, { method: 'POST', headers: { cookie: cookieB, origin: front }, body: JSON.stringify({ requestText: TEXT, requestId: 'browser-b' }) })).status, 202)

  const list = async (cookie) => (await (await fetch(`${front}${API_PREFIX}/tasks`, { headers: { cookie } })).json()).tasks.map((item) => item.requestId)
  assert.deepEqual(await list(cookieA), ['browser-a'])
  assert.deepEqual(await list(cookieB), ['browser-b'])
  assert.equal((await fetch(`${front}${API_PREFIX}/tasks/${taskA.id}`, { headers: { cookie: cookieB } })).status, 404)
  assert.equal((await fetch(`${front}${API_PREFIX}/tasks/${taskA.id}`, { headers: { cookie: cookieA } })).status, 200)
  assert.equal((await fetch(`${front}${API_PREFIX}/tasks/${taskA.id}`, { headers: { cookie: cookieA, origin: 'https://evil.example' } })).status, 403)

  /* 另一个环境的 Cookie 名不参与：即使带着它也没有身份；不带 Cookie 同样没有 */
  assert.equal((await fetch(`${front}${API_PREFIX}/tasks`, { headers: { cookie: 'plaza_auth_prod=access-a' } })).status, 401)
  assert.equal((await fetch(`${front}${API_PREFIX}/tasks`)).status, 401)
  /* 上游不再认可这个令牌（例如已停用）：同一个 Cookie 立刻失去身份 */
  assert.equal((await fetch(`${front}${API_PREFIX}/tasks`, { headers: { cookie: 'plaza_auth_test=access-z' } })).status, 401)
  assert.equal((await fetch(`${front}/api/auth/me`, { headers: { cookie: cookieA } })).status, 200)
})

test('账号标识与上游状态：空标识不建立归属，上游不可用时是 503 而不是 401', async (t) => {
  const respond = (data) => async () => Response.json({ code: 0, data }, { status: 200 })
  const cases = [[{ id: '' }, 401], [{ id: '   ' }, 401], [{}, 401], [{ id: 'a b' }, 401], [{ userId: 42 }, 200], [{ id: 'u-1' }, 200]]
  for (const [data, expected] of cases) {
    const { base } = await setup(t, { testIdentities: false, sources: [createUnifiedIdentity({ env: 'test', fetch: respond(data) })] })
    const response = await fetch(`${base}/tasks`, { headers: as('z'.repeat(64)) })
    assert.equal(response.status, expected, JSON.stringify(data))
    if (expected === 200) assert.equal(response.headers['cache-control'], 'no-store')
  }
  const { base } = await setup(t, { testIdentities: false, sources: [createUnifiedIdentity({ env: 'test', fetch: async () => { throw new TypeError('fetch failed') } })] })
  assert.equal((await fetch(`${base}/tasks`, { headers: as('z'.repeat(64)) })).status, 503)
})

test('同源代理只接受本机回环的 http 地址，只转 /api/auth/sandbox 下的请求', () => {
  for (const target of ['https://127.0.0.1:8790', 'http://example.com:8790', 'http://127.0.0.1:8790/api', 'http://user:pw@127.0.0.1:8790', 'http://127.0.0.1:8790?x=1']) {
    assert.throws(() => createTaskApiProxy({ target }), /PLAZA_TASK_API_URL/)
  }
  const proxy = createTaskApiProxy({ target: 'http://127.0.0.1:8790' })
  let captured = null
  const fake = (url) => {
    captured = null
    const req = { url, method: 'POST', headers: { host: 'plaza.test' }, pipe: (upstream) => { captured = upstream; upstream.destroy() } }
    const res = { headersSent: false, writeHead() {}, end() {}, destroy() {}, on() {} }
    return proxy(req, res)
  }
  assert.equal(fake('/api/auth/me'), false)
  assert.equal(fake('/api/authx/sandbox/tasks'), false)
  assert.equal(fake(`${API_PREFIX}/tasks`), true)
  assert.equal(captured.getHeader('host'), '127.0.0.1:8790')
  assert.equal(captured.path, `${API_PREFIX}/tasks`)
  assert.equal(captured.method, 'POST')
})

test('邀请名单在验明身份后对全部业务入口生效', async t => {
  const { base } = await setup(t, { invitedOwners: ['test:A'] })
  const read = (token, path) => fetch(base + path, { headers: { Authorization: 'Bearer ' + token } })
  assert.equal((await read(TOKEN_A, '/tasks')).status, 200)
  for (const path of ['/tasks','/tasks/task-unknown','/tasks/task-unknown/events','/tasks/task-unknown/downloads/0']) {
    assert.equal((await read(TOKEN_B, path)).status, 403)
  }
})

test('独立 API 随广场读取身份环境，显式切换环境时重新选择地址', async t => {
  const dir = await mkdtemp(join(tmpdir(),'plaza-login-config-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = pathToFileURL(join(dir, 'plaza.env'))
  await writeFile(file,'PLAZA_ENV=test\nPLAZA_AUTH_PLATFORM_URL=https://identity.example.test\nOTHER_KEY=unrelated\n')
  const shared = await identitySettings({}, file)
  assert.equal(shared.env, 'test')
  assert.equal(shared.platformUrl, 'https://identity.example.test')
  assert.equal(Object.hasOwn(shared, 'OTHER_KEY'), false)
  assert.equal((await identitySettings({ PLAZA_ENV: 'prod' }, file)).platformUrl, undefined)
})

test('用户可暂停和续跑自己的任务，事件重连跨过旧暂停后继续接收新状态', async t => {
  const { base } = await setup(t)
  const created = await fetch(base + '/tasks', { method: 'POST', headers: as(TOKEN_A), body: JSON.stringify({ requestText: TEXT }) })
  const id = (await created.json()).task.id
  const path = base + '/tasks/' + id
  const change = (action, token = TOKEN_A) => fetch(path + '/' + action, { method: 'POST', headers: as(token) })
  for (const action of ['pause','resume','cancel']) assert.equal((await change(action, TOKEN_B)).status, 404)
  const paused = (await (await change('pause')).json()).task
  assert.equal(paused.status, 'paused')
  assert.equal(paused.canResume, true)
  assert.equal(paused.hasCheckpoint, false)
  const older = await fetch(path + '/events', { headers: as(TOKEN_A), signal: AbortSignal.timeout(3000) })
  assert.match(older.text, /event: task.paused/)
  const resumed = (await (await change('resume')).json()).task
  assert.equal(resumed.status, 'queued')
  assert.equal(resumed.resumes, 1)
  const stream = openStream(path + '/events', as(TOKEN_A))
  try {
    await stream.until(events => events.some(e => e.event === 'task.resumed'))
    assert.equal((await change('cancel')).status, 202)
    await stream.until(events => events.some(e => e.event === 'task.cancelled'))
    assert.equal(stream.events.at(-1).event, 'task.cancelled')
  } finally { stream.close() }
})

test('终止已保存的任务会解除检查点引用并回收文件', async t => {
  const { base, store, dir } = await setup(t)
  const { task } = store.submit({ ownerId:'test:A', requestId:'checkpoint-cancel', skill:'wechat-report', requestText:TEXT })
  store.acquireLease({ workerId:'qa', pid:process.pid })
  const run = store.claimNext({ workerId:'qa', globalSlots:1, userSlots:1 })
  const root = '1'.repeat(32)
  const ref = { id:root, digest:'a'.repeat(64), ownerId:task.ownerId, taskId:task.id, attemptId:run.attemptId, image:'fixture' }
  const marker = join(dir, 'checkpoints', root, 'manifest.json')
  await mkdir(join(dir, 'checkpoints', root), { recursive:true })
  await writeFile(marker, '{}')
  store.requestPause(task.ownerId,task.id)
  store.commitPause({ taskId:task.id, workerId:'qa', attemptId:run.attemptId, checkpoint:ref, turnInput:'{}' })
  const path = base + '/tasks/' + task.id + '/cancel'
  assert.equal((await fetch(path, { method:'POST',headers:as(TOKEN_B) })).status,404)
  assert.equal(await readFile(marker, 'utf8'), '{}')
  const cancelled = await (await fetch(path, { method:'POST', headers:as(TOKEN_A) })).json()
  assert.equal(cancelled.task.status, 'cancelled')
  assert.equal(cancelled.task.hasCheckpoint,false)
  assert.equal(store.get('test:A',task.id).checkpoint,null)
  await assert.rejects(readFile(marker), { code:'ENOENT' })
})

test('所有者显式发布单份网页，可匿名读取其资产，撤回使原链接失效', async t => {
  const { store, base, dir } = await setup(t)
  const created = await fetch(base + '/tasks', { method: 'POST', headers: as(TOKEN_A), body: JSON.stringify({ requestText: TEXT }) })
  assert.equal(created.status, 202)
  const task = await deliver(store, dir)
  const taskUrl = base + '/tasks/' + task.id
  const manage = taskUrl + '/publications/0'
  const manageAs = (method, token) => fetch(manage, { method, headers: as(token) })
  assert.deepEqual(await (await manageAs('GET', TOKEN_A)).json(), { path: null })
  for (const method of ['GET', 'POST', 'DELETE']) assert.equal((await manageAs(method, TOKEN_B)).status, 404)
  assert.equal((await fetch(manage, { method: 'POST' })).status, 401)
  assert.equal((await fetch(taskUrl + '/publications/1', { method: 'POST', headers: as(TOKEN_A) })).status, 404)
  const published = await (await manageAs('POST', TOKEN_A)).json()
  assert.match(published.path, /\/published\/[0-9a-f]{48}\/$/)
  assert.deepEqual(await (await manageAs('POST', TOKEN_A)).json(), published)
  const page = new URL(published.path, base).href
  const html = await fetch(page)
  assert.equal(html.status, 200)
  assert.match(html.headers['cache-control'], /no-store/)
  assert.match(html.text, /page_01\.png/)
  assert.equal((await fetch(page + 'assets/page_01.png', { headers: { origin: 'null' } })).status, 200)
  assert.equal((await fetch(page + 'files/0.zip')).status, 404)
  assert.equal((await fetch(taskUrl + '/downloads/0')).status, 401)
  assert.equal((await fetch(taskUrl + '/downloads/0', { headers: as(TOKEN_A) })).status, 200)
  assert.deepEqual(await (await manageAs('DELETE', TOKEN_A)).json(), { path: null })
  assert.equal((await fetch(page)).status, 404)
  assert.equal((await fetch(page + 'assets/page_01.png')).status, 404)
  assert.notEqual((await (await manageAs('POST', TOKEN_A)).json()).path, published.path)
})

test('从受信目录选择不同智能体，提交和重试共用同一任务入口', async t => {
  const { base } = await setup(t)
  assert.equal((await fetch(base + '/skills')).status, 401)
  const { skills } = await (await fetch(base + '/skills', { headers: as(TOKEN_A) })).json()
  assert.ok(skills.some(s => s.id === 'training-program-design'))
  assert.ok(skills.some(s => s.id === 'wechat-report'))
  const post = (skill, requestText) => fetch(base + '/tasks', { method: 'POST', headers: as(TOKEN_A), body: JSON.stringify({ skill, requestId: 'one-id', requestText }) })
  const first = await post('training-program-design', '为广东省人工智能专业编制培养方案')
  assert.equal(first.status, 202)
  assert.equal((await first.json()).task.skill, 'training-program-design')
  assert.equal((await post('training-program-design', '为广东省人工智能专业编制培养方案')).status, 200)
  assert.equal((await post('wechat-report', TEXT)).status, 409)
})

test('只对需要成品且停在开场计划的空回合补发一次执行提示', async () => {
  const { followUpOf, loadSkillRegistry } = await import('../src/skill-registry.ts')
  const registry = await loadSkillRegistry()
  const program = registry.get('training-program-design')
  const state = { turn: { settled: true, reason: null, finalText: '我将先读取培养方案。', toolCalls: 0 }, askedUser: () => false }
  assert.equal(followUpOf(program, state)?.reason, 'no_tools_after_plan')
  assert.equal(followUpOf(program, { ...state, askedUser: () => true }), null)
  for (const turn of [{ toolCalls: 1 }, { finalText: '请提供专业代码，我会继续。' }, { settled: false }]) {
    assert.equal(followUpOf(program, { ...state, turn: { ...state.turn, ...turn } }), null)
  }
  assert.equal(followUpOf(registry.get('industry-education-policy'), state), null)
})

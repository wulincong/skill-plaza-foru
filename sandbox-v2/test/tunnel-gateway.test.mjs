import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import test from 'node:test'
import { Gateway } from '../src/gateway.ts'
import { Tunnel } from '../src/tunnel.ts'
import { wechatScope } from '../src/wechat-scope.ts'

test('回环中继在网关握手后取得完整的模型列表并关闭临时网关', async () => {
  const gateway = new Gateway({ model: { provider: 'test', modelId: 'fixture', upstream: 'http://127.0.0.1:1' } })
  await gateway.listen()
  const grant = gateway.authorize('model-list-regression')
  const stdout = new PassThrough()
  const closed = Promise.withResolvers()
  const chunks = []
  const link = {
    stdout,
    backlogged: false,
    async write(bytes) {
      const frame = JSON.parse(bytes)
      if (frame.t === 'data') chunks.push(Buffer.from(frame.b, 'base64'))
      if (frame.t === 'close') closed.resolve()
    },
  }
  const tunnel = new Tunnel(link, () => gateway.connect(grant))
  const send = (frame) => stdout.write(JSON.stringify(frame) + '\n')
  const timeout = setTimeout(() => closed.reject(Error('网关响应超时')), 3000)
  try {
    send({ t: 'open', c: 1 })
    const get = 'GET /v1/models HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\n\r\n'
    send({ t: 'data', c: 1, b: Buffer.from(get).toString('base64') })
    await closed.promise
    const response = Buffer.concat(chunks).toString()
    assert.match(response, /^HTTP\/1\.1 200 /)
    assert.equal(JSON.parse(response.split('\r\n\r\n')[1]).data[0].id, 'fixture')
  } finally {
    clearTimeout(timeout)
    tunnel.stop()
    stdout.destroy()
    await gateway.close()
  }
})


async function post(gateway, grant, path, payload) {
  const socket = await gateway.connect(grant)
  const body = JSON.stringify(payload)
  socket.on('error', () => {})
  socket.resume()
  socket.write(`POST ${path} HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`)
  return socket
}

test('撤销一个任务中途的模型调用，同时保留其他任务的授权', { timeout: 5000 }, async () => {
  const received = Promise.withResolvers()
  const disconnected = Promise.withResolvers()
  const upstream = createServer((_req, res) => {
    res.once('close', () => disconnected.resolve())
    received.resolve()
  })
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve))
  const gateway = new Gateway({ model: { provider: 'test', modelId: 'fixture', upstream: 'http://127.0.0.1:' + upstream.address().port } })
  try {
    await gateway.listen()
    const first = gateway.authorize('first')
    const other = gateway.authorize('other')
    const client = await post(gateway, first, '/v1/chat/completions', { model: 'fixture', messages: [] })
    await received.promise
    gateway.revoke('first')
    await disconnected.promise
    await assert.rejects(gateway.connect(first))
    const stillAuthorized = await gateway.connect(other)
    stillAuthorized.destroy()
    client.destroy()
  } finally {
    upstream.closeAllConnections()
    await gateway.close()
    await new Promise(resolve => upstream.close(resolve))
  }
})

test('被撤销的查询进程退出，过期的授权无法再次连接', { timeout: 5000 }, async () => {
  const repository = await mkdtemp(join(tmpdir(), 'plaza-query-cancel-'))
  const scripts = join(repository, 'scripts')
  const talentRoot = join(repository, 'work')
  const gateway = new Gateway({ repository, talentRoot, model: { provider: 'test', modelId: 'fixture', upstream: 'http://127.0.0.1:1' }, limits: { grantLifetimeMs: 1000 } })
  try {
    await mkdir(scripts)
    await writeFile(join(scripts, 'talent-data-query.mjs'), "import {writeFileSync} from 'node:fs'; writeFileSync('pid',String(process.pid)); setInterval(()=>{},1000)")
    await gateway.listen()
    const grant = gateway.authorize('query-cancel', wechatScope('广东省人工智能产业'))
    const socket = await post(gateway, grant, '/talent/resolve', { args: ['--kind', 'industry', '--name', '人工智能'] })
    let pid = 0
    for (let attempt = 0; attempt < 75 && !pid; attempt++) {
      pid = Number(await readFile(join(talentRoot, grant.runId, 'resolve-1/pid'), 'utf8').catch(() => ''))
      if (!pid) await delay(10)
    }
    assert(pid > 0)
    gateway.revoke(grant.runId)
    await gateway.close()
    assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'})
    socket.destroy()
    await gateway.listen()
    const expires = gateway.authorize('expires')
    await delay(1100)
    await assert.rejects(gateway.connect(expires))
  } finally {
    await gateway.close()
    await rm(repository, { recursive: true, force: true })
  }
})


test('连接上限和未完整的超长帧会关闭对应中继，释放慢握手占用', async () => {
  const stdout = new PassThrough()
  const sent = []
  const pending = Promise.withResolvers()
  const tunnel = new Tunnel({ stdout, write: async data => { sent.push(JSON.parse(data)) } }, () => pending.promise)
  for (let id = 1; id <= 33; id++) stdout.write(JSON.stringify({ t: 'open', c: id }) + '\n')
  assert.equal(tunnel.active, 32)
  assert.deepEqual(sent, [{ t: 'close', c: 33 }])
  stdout.write(Buffer.alloc(1024 * 1024 + 1, 32))
  assert.equal(tunnel.active, 0)
  assert.deepEqual(sent.at(-1), { t: 'stop' })
  await assert.rejects(tunnel.ready)
  pending.reject(new Error('test finished'))
  stdout.destroy()
})

test('超出地域的统计请求在宿主调用之前被拒绝', { timeout: 5000 }, async () => {
  const gateway = new Gateway({ model: { provider: 'test', modelId: 'fixture', upstream: 'http://127.0.0.1:1' } })
  try {
    await gateway.listen()
    const grant = gateway.authorize('scope-review', wechatScope('广东省人工智能产业'))
    const query = {
      schema: 'talent-query/1', sourceId: 'talent-main', metrics: ['positions.count'],
      cohorts: [{ id: 'all', filters: { region: { level: 'province', name: '江苏省' }, industries: [{ id: '26' }] } }],
      output: { exports: [], previewRows: 0 },
    }
    const socket = await post(gateway, grant, '/talent/query', { request: query })
    const reply = await new Promise((resolve, reject) => { socket.once('data', resolve); socket.once('error', reject) })
    assert.match(reply.toString('utf8'), /^HTTP\/1\.1 403 /)
    assert.equal(gateway.auditFor('scope-review').at(-1)?.detail?.reason, 'out_of_scope')
    socket.destroy()

    query.cohorts[0].filters.region.name = '广东省'
    query.execution = { freshness: 'latest' }
    const invalid = await post(gateway, grant, '/talent/query', { request: query })
    const message = await new Promise((resolve, reject) => { invalid.once('data', resolve); invalid.once('error', reject) })
    assert.match(message.toString(), /^HTTP\/1\.1 400 /)
    assert.match(message.toString(), /freshness.*live.*cache-ok/)
    invalid.destroy()
  } finally { await gateway.close() }
})

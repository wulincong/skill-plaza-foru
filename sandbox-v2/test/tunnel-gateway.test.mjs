import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { Gateway } from '../src/gateway.ts'
import { Tunnel } from '../src/tunnel.ts'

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

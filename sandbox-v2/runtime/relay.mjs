/* 沙箱内的回环中继。沙箱没有任何网络接口，Pi 与取数工具只能连本机回环地址；
   这里把每条 TCP 连接的分帧字节流交给自己的 stdin/stdout，由受信 Worker 转到宿主网关。
   中继不持有任何凭据，授权由 Worker 在沙箱之外附加。
   协议为按行分隔的 JSON，数据以 base64 承载：
     中继 → Worker  {t:"ready"} {t:"open",c} {t:"data",c,b} {t:"close",c}
     Worker → 中继  {t:"data",c,b} {t:"close",c} {t:"stop"} */

import net from 'node:net'

const port = Number(process.env.PLAZA_RELAY_PORT)
const input = process.stdin
const output = process.stdout
const peers = new Map()
let next = 1
let uplinkFull = false
let downlinkFull = false

const send = (frame) => {
  uplinkFull = !output.write(`${JSON.stringify(frame)}\n`)
  if (uplinkFull) for (const socket of peers.values()) socket.pause()
}

output.on('drain', () => {
  uplinkFull = false
  for (const socket of peers.values()) socket.resume()
})

const writeDown = (socket, chunk) => {
  if (socket.write(chunk)) return
  /* 沙箱一侧读得慢：暂停读取 stdin，等这个 socket 可写再继续 */
  downlinkFull = true
  input.pause()
}

/* allowHalfOpen：对端写完后仍要等上游的响应，不能在读到 FIN 时自动关闭回程方向 */
net.createServer({ allowHalfOpen: true }, (socket) => {
  const id = next++
  let halfClosed = false
  peers.set(id, socket)
  send({ t: 'open', c: id })
  socket.on('data', (chunk) => send({ t: 'data', c: id, b: chunk.toString('base64') }))
  socket.on('drain', () => {
    if (downlinkFull) {
      downlinkFull = false
      input.resume()
    }
  })
  /* 沙箱一侧写完了（HTTP 客户端的半关闭）：只通知 Worker，连接保留到上游关闭，
     否则上游稍后返回的响应会因为找不到连接而被丢弃 */
  socket.on('end', () => {
    if (halfClosed || !peers.has(id)) return
    halfClosed = true
    send({ t: 'close', c: id })
  })
  const gone = () => {
    if (!peers.delete(id) || halfClosed) return
    send({ t: 'close', c: id })
  }
  socket.on('error', gone)
  socket.on('close', gone)
}).listen(port, '127.0.0.1', () => send({ t: 'ready', port }))

let buffer = ''
input.setEncoding('utf8')
input.on('data', (chunk) => {
  buffer += chunk
  let newline
  while ((newline = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, newline)
    buffer = buffer.slice(newline + 1)
    if (!line) continue
    let frame
    try {
      frame = JSON.parse(line)
    } catch {
      continue
    }
    const socket = peers.get(frame.c)
    if (frame.t === 'data' && socket) writeDown(socket, Buffer.from(String(frame.b), 'base64'))
    else if (frame.t === 'close' && socket) {
      /* 上游已关闭：不再有下行数据 */
      peers.delete(frame.c)
      socket.end()
    } else if (frame.t === 'stop') process.exit(0)
  }
})
input.on('end', () => process.exit(0))
input.on('error', () => process.exit(0))

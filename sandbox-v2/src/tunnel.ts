/* Worker 侧的隧道端。沙箱内的中继把每条回环 TCP 连接交到这里，这里逐条接到宿主网关。
   授权在这里附加，所以隧道对面的任何数据都只是未授信的字节流。 */

import { type Socket } from 'node:net'
import type { AttachedStreams } from './docker.ts'

export interface TunnelStats {
  opened: number
  closed: number
  bytesUp: number
  bytesDown: number
}

interface Peer {
  socket: Socket | null
  /* 上游连上之前沙箱已经发来的数据 */
  pending: Buffer[]
  /* 沙箱一侧已结束写入 */
  ended: boolean
}

export class Tunnel {
  readonly stats: TunnelStats = { opened: 0, closed: 0, bytesUp: 0, bytesDown: 0 }
  /* 中继监听的回环端口 */
  readonly ready: Promise<number>
  private readonly link: AttachedStreams
  private readonly connectUpstream: () => Promise<Socket>
  private readonly peers = new Map<number, Peer>()
  private buffer = ''
  private stopped = false
  private resolveReady: (port: number) => void = () => undefined
  private rejectReady: (error: Error) => void = () => undefined

  constructor(link: AttachedStreams, connectUpstream: () => Promise<Socket>) {
    this.link = link
    this.connectUpstream = connectUpstream
    this.ready = new Promise<number>((resolve, reject) => {
      this.resolveReady = resolve
      this.rejectReady = reject
    })
    link.stdout.on('data', (chunk: Buffer) => this.ingest(chunk))
    link.stdout.on('end', () => {
      this.rejectReady(new Error('沙箱中继的输出流已结束'))
      this.dropAll()
    })
  }

  get active(): number {
    return this.peers.size
  }

  private send(frame: Record<string, unknown>) {
    void this.link.write(Buffer.from(`${JSON.stringify(frame)}\n`, 'utf8')).catch(() => undefined)
  }

  private ingest(chunk: Buffer) {
    this.buffer += chunk.toString('utf8')
    let newline: number
    while ((newline = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, newline)
      this.buffer = this.buffer.slice(newline + 1)
      if (line) void this.handle(line)
    }
  }

  private async handle(line: string) {
    let frame: { t?: string; c?: number; b?: string; port?: number }
    try {
      frame = JSON.parse(line)
    } catch {
      return
    }
    if (frame.t === 'ready') {
      if (typeof frame.port === 'number') this.resolveReady(frame.port)
      return
    }
    if (typeof frame.c !== 'number') return
    const id = frame.c
    if (frame.t === 'open') {
      if (this.stopped || this.peers.has(id)) return
      const peer: Peer = { socket: null, pending: [], ended: false }
      this.peers.set(id, peer)
      this.stats.opened++
      await this.attach(id, peer)
      return
    }
    const peer = this.peers.get(id)
    if (!peer) return
    if (frame.t === 'data' && typeof frame.b === 'string') {
      const data = Buffer.from(frame.b, 'base64')
      this.stats.bytesUp += data.length
      if (peer.socket && !peer.ended) peer.socket.write(data)
      /* 上游连上之前先暂存，条数设上限，避免无人读取时无界堆积 */
      else if (!peer.socket && !peer.ended && peer.pending.length < 64) peer.pending.push(data)
      return
    }
    if (frame.t === 'close') {
      peer.ended = true
      if (peer.socket) peer.socket.end()
      else {
        /* 上游还没连上沙箱就断开了：连接不再需要 */
        if (this.peers.delete(id)) this.stats.closed++
        peer.pending.length = 0
      }
    }
  }

  private async attach(id: number, peer: Peer) {
    let socket: Socket
    try {
      socket = await this.connectUpstream()
    } catch {
      if (this.peers.delete(id)) this.stats.closed++
      return
    }
    if (this.peers.get(id) !== peer || this.stopped) {
      socket.destroy()
      return
    }
    peer.socket = socket
    socket.on('data', (chunk: Buffer) => {
      if (this.peers.get(id) !== peer) return
      this.stats.bytesDown += chunk.length
      this.send({ t: 'data', c: id, b: chunk.toString('base64') })
      /* 中继那边读得慢：先不再读上游，等隧道写缓冲退下去 */
      if (this.link.backlogged) {
        socket.pause()
        void this.link.drained().then(() => socket.resume())
      }
    })
    socket.on('close', () => this.finish(id, peer))
    socket.on('error', () => this.finish(id, peer))
    // 握手后上游暂停读取，等本连接的响应处理器就绪再恢复。
    socket.resume()
    for (const data of peer.pending.splice(0)) {
      if (socket.destroyed) break
      socket.write(data)
    }
    if (peer.ended) socket.end()
  }

  private finish(id: number, peer: Peer) {
    if (this.peers.delete(id)) {
      this.stats.closed++
      this.send({ t: 'close', c: id })
    }
    peer.socket?.destroy()
  }

  private dropAll() {
    for (const peer of this.peers.values()) peer.socket?.destroy()
    this.peers.clear()
  }

  /* 通知中继退出并关闭全部上游连接 */
  stop() {
    this.stopped = true
    this.send({ t: 'stop' })
    this.dropAll()
  }
}

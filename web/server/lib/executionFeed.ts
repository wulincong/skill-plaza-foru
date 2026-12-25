import type { ServerResponse } from 'node:http'
import type { ExecutionStep } from '../../shared/execution.ts'

/** One submitting browser can watch a turn in multiple tabs. The job owns the
 * feed, never the HTTP response. Each update replaces one complete step. */
export class ExecutionFeed {
  private readonly clients = new Set<ServerResponse>()
  readonly steps: ExecutionStep[] = []
  private ended = false
  version = 0

  private send(res: ServerResponse, data: string) {
    if (res.destroyed || res.writableEnded) return
    // A sleeping tab can reconnect and replay. Do not buffer a slow tab indefinitely.
    if (res.writableLength > 1024 * 1024) { res.destroy(); return }
    res.write(data)
  }

  subscribe(res: ServerResponse) {
    if (this.ended) { res.writeHead(204).end(); return }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'private, no-store, no-transform',
      'X-Accel-Buffering': 'no',
    })
    this.clients.add(res)
    const heartbeat = setInterval(() => this.send(res, ': ping\n\n'), 15000)
    res.once('close', () => {
      clearInterval(heartbeat)
      this.clients.delete(res)
    })
    this.send(res, ': connected\n\n')
    for (const [index, step] of this.steps.entries()) this.send(res, frame(index, step, this.version))
  }

  publish(index: number, step: ExecutionStep) {
    if (this.ended || !Number.isSafeInteger(index) || index < 0 || index > this.steps.length) return
    this.steps[index] = step
    const data = frame(index, step, ++this.version)
    for (const client of this.clients) this.send(client, data)
  }

  finish() {
    this.ended = true
    for (const res of this.clients) res.end('data: [DONE]\n\n')
    this.clients.clear()
  }
}

function frame(index: number, step: ExecutionStep, version: number) {
  return 'data: ' + JSON.stringify({ type:'execution', index, step, version }) + '\n\n'
}

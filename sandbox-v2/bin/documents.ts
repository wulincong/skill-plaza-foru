import { createServer } from 'node:http'
import { spawn, execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { documentSocket } from '../src/documents.ts'

if (process.argv[1] && import.meta.url === 'file://' + process.argv[1]) {
  process.umask(0o077)
  const images = (await readFile(new URL('../documents/images.lock', import.meta.url), 'utf8')).trim().split('\n')
  if (images.length !== 2 || !images.every((id) => /^sha256:[0-9a-f]{64}$/.test(id))) throw Error('请先构建文档镜像')
  await mkdir(dirname(documentSocket), { recursive: true, mode: 0o700 })
  await rm(documentSocket, { force: true })

  function execute(kind: 'pdf' | 'latex', data: Buffer, signal: AbortSignal) {
    const name = 'plaza-doc-' + randomUUID()
    return new Promise<Buffer>((resolve, reject) => {
      const child = spawn(
        'docker',
        [
          'run',
          '--pull=never',
          '--name',
          name,
          '--rm',
          '-i',
          '--runtime=runsc',
          '--network=none',
          '--read-only',
          '--tmpfs',
          '/tmp:rw,nosuid,nodev,noexec,size=128m,mode=1777',
          '--cap-drop=ALL',
          '--security-opt=no-new-privileges',
          '--user=65532:65532',
          '--pids-limit=192',
          '--memory=768m',
          '--cpus=1',
          '--ulimit',
          'fsize=16777216:16777216',
          '--entrypoint=/usr/bin/timeout',
          images[kind === 'pdf' ? 0 : 1],
          '-k',
          '2',
          '45',
          'python3',
          '-I',
          '/processor.py',
          kind,
        ],
        { stdio: ['pipe', 'pipe', 'ignore'], signal },
      )
      const chunks: Buffer[] = []
      let size = 0
      child.stdout.on('data', (chunk) => {
        size += chunk.length
        if (size > 9 * 1024 * 1024) child.kill()
        else chunks.push(chunk)
      })
      child.stdin.on('error', () => {})
      child.on('error', reject)
      child.stdin.end(data)
      child.once('close', (code) => {
        if (code === 0 && !signal.aborted && size <= 9 * 1024 * 1024) resolve(Buffer.concat(chunks))
        else reject(Error('处理超时或失败'))
      })
    }).catch((error) => {
      execFile('docker', ['rm', '-f', name], { timeout: 10000 }, () => {})
      throw error
    })
  }

  let active = 0
  const server = createServer(async (req, res) => {
    const send = (status: number, error: string) => res.writeHead(status).end(JSON.stringify({ error }))
    if (req.method !== 'POST' || !['/pdf', '/latex'].includes(req.url || '')) return send(404, '未知操作')
    if (active >= 4) return send(503, '文档服务忙，请重试')
    active++
    const controller = new AbortController()
    res.on('close', () => controller.abort())
    try {
      const kind = req.url === '/pdf' ? 'pdf' : 'latex'
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > (kind === 'pdf' ? 6 * 1024 * 1024 : 512 * 1024)) return send(413, '文件过大')
        chunks.push(chunk)
      }
      const output = await execute(
        kind,
        Buffer.concat(chunks),
        AbortSignal.any([controller.signal, AbortSignal.timeout(50_000)]),
      )
      JSON.parse(output.toString())
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(output)
    } catch {
      send(422, '文档处理失败或超时')
    } finally {
      active--
    }
  })
  server.requestTimeout = 15000
  server.listen(documentSocket, () => void chmod(documentSocket, 0o600))
}

/* 沙箱与宿主网关之间的桥：在沙箱里启动回环中继，把它交来的每条连接接到网关的已鉴权连接。
   沙箱没有任何网络接口，这是它访问已授权模型与受管取数的唯一通道。 */

import { readFile } from 'node:fs/promises'
import { SandboxError } from './errors.ts'
import type { Gateway, GatewayGrant } from './gateway.ts'
import type { SandboxHandle } from './sandbox.ts'
import { Tunnel, type TunnelStats } from './tunnel.ts'

/* 中继在沙箱回环地址上监听的端口；Pi 与取数入口都连这里 */
export const RELAY_PORT = 8080
export const relayUrl = `http://127.0.0.1:${RELAY_PORT}/v1`

export interface Bridge {
  readonly url: string
  readonly tunnel: Tunnel
  stats(): TunnelStats
  stop(): void
}

export async function openBridge(handle: SandboxHandle, gateway: Gateway, grant: GatewayGrant, options: { openTimeoutMs?: number } = {}): Promise<Bridge> {
  const source = await readFile(new URL('../runtime/relay.mjs', import.meta.url), 'utf8')
  const link = await handle.openExec(['node', '-e', source], [`PLAZA_RELAY_PORT=${RELAY_PORT}`, 'NODE_DISABLE_COMPILE_CACHE=1'])
  const tunnel = new Tunnel(link, () => gateway.connect(grant))
  let timer: NodeJS.Timeout | undefined
  const overdue = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new SandboxError('START_FAILED', '沙箱里的中继没有在约定时间内就绪')), options.openTimeoutMs ?? 20_000)
  })
  let port: number
  try {
    port = await Promise.race([tunnel.ready, overdue])
  } catch (error) {
    tunnel.stop()
    throw error
  } finally {
    clearTimeout(timer)
  }
  return {
    url: `http://127.0.0.1:${port}/v1`,
    tunnel,
    stats: () => ({ ...tunnel.stats }),
    stop: () => tunnel.stop(),
  }
}

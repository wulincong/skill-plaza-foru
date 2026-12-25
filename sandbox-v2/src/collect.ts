/* 留存：容器冻结后从静止的 /work 取回交付物与会话记录，按清单校验后写入私有存储。
   交付物沿用现网的 delivery.json 与 publishDelivery：从沙箱导出到暂存目录时拒绝特殊文件与越界路径，
   再由同一套校验决定哪些文件可以进入私有存储。 */

import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { publishDelivery } from '../../web/server/lib/delivery.ts'
import { SandboxError } from './errors.ts'
import type { SandboxHandle } from './sandbox.ts'
import { readTar } from './tar.ts'

const MAX_FILE_BYTES = 64 * 1024 * 1024
const MAX_TOTAL_BYTES = 256 * 1024 * 1024
const MAX_FILES = 2000
const MAX_RECORD_BYTES = 128 * 1024 * 1024

export interface StoredFile {
  path: string
  size: number
  sha256: string
}

export interface CollectedDelivery {
  id: string
  manifest: Record<string, unknown>
  directory: string
  files: StoredFile[]
  bytes: number
}

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex')

/* 清单里的路径：工作区内的相对路径，各段都不能为空、不能回退、不能是隐藏目录 */
function declaredPath(value: unknown, privateRecord = false): string {
  if (typeof value !== 'string' || !value || /[\\\0]/.test(value) || value.startsWith('/')) {
    throw new SandboxError('VERIFY_FAILED', `交付清单里的路径无效：${String(value)}`)
  }
  const path = value.replace(/\/+$/, '')
  if (path.split('/').some((part) => !part || part === '.' || part === '..' || (!privateRecord && part.startsWith('.')))) {
    throw new SandboxError('VERIFY_FAILED', `交付清单里的路径包含无效路径段：${value}`)
  }
  return path
}

/* 把归档接口返回的 tar 展开到 staging 下指定的相对位置。
   归档以被导出路径的末段名为根；只接受普通文件与目录，符号链接、设备和越界条目直接拒绝 */
interface CollectionBudget {
  bytes: number
  count: number
  limit: number
}

async function extract(handle: SandboxHandle, staging: string, path: string, budget: CollectionBudget): Promise<StoredFile[]> {
  const root = path.split('/').at(-1)!
  const archive = await handle.exportWork(path)
  const stored: StoredFile[] = []
  for (const entry of readTar(archive)) {
    const parts = entry.name.split('/')
    if (parts[0] !== root || /[\\\0]/.test(entry.name) || parts.slice(1).some((part) => !part || part === '.' || part === '..')) {
      throw new SandboxError('VERIFY_FAILED', `${path} 里有越界的条目：${entry.name}`)
    }
    if (entry.type !== 'file' && entry.type !== 'dir') throw new SandboxError('VERIFY_FAILED', `${path} 里有特殊文件：${entry.name}`)
    if (entry.type === 'dir') continue
    if (entry.size > MAX_FILE_BYTES) throw new SandboxError('VERIFY_FAILED', `${path} 里有文件超过单文件上限：${entry.name}`)
    budget.bytes += entry.size
    budget.count++
    if (budget.bytes > budget.limit || budget.count > MAX_FILES) throw new SandboxError('VERIFY_FAILED', '归档内容超过本次收集允许的大小或文件数量')
    const file = join(staging, dirname(path), entry.name)
    await mkdir(dirname(file), { recursive: true, mode: 0o700 })
    await writeFile(file, entry.data, { mode: 0o600, flag: 'wx' })
    stored.push({ path: file, size: entry.size, sha256: sha256(entry.data) })
  }
  if (!stored.length) throw new SandboxError('VERIFY_FAILED', `${path} 里没有文件`)
  return stored
}

async function indexDirectory(folder: string): Promise<StoredFile[]> {
  const files: StoredFile[] = []
  for (const name of (await readdir(folder)).sort()) {
    const file = join(folder, name)
    if ((await stat(file)).isDirectory()) files.push(...(await indexDirectory(file)))
    else {
      const data = await readFile(file)
      files.push({ path: file, size: data.length, sha256: sha256(data) })
    }
  }
  return files
}

/* 沙箱处于冻结状态时调用：manifest 来自 /work/delivery.json，交付范围完全由它声明 */
export async function collectDelivery(
  handle: SandboxHandle, store: string, manifest: unknown, verifyStaging?: (staging: string) => Promise<void>,
): Promise<CollectedDelivery> {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new SandboxError('VERIFY_FAILED', 'delivery.json 必须是对象')
  const declared = manifest as { web?: { directory?: unknown }[]; files?: { path?: unknown }[] }
  const staging = await mkdtemp(join(store, '.staging-'))
  try {
    const budget = { bytes: 0, count: 0, limit: MAX_TOTAL_BYTES }
    for (const item of declared.web ?? []) {
      declaredPath((item as {entry?:unknown}).entry)
      await extract(handle, staging, declaredPath(item.directory), budget)
    }
    for (const item of declared.files ?? []) await extract(handle, staging, declaredPath(item.path), budget)
    if (verifyStaging) await verifyStaging(staging)
    const links = publishDelivery(staging, manifest as never, store, 'http://127.0.0.1')
    const url = links.webLinks?.[0]?.url ?? links.downloads?.[0]?.url
    const id = url && /^\/(?:p|api\/deliveries)\/([a-f0-9]{32})\//.exec(new URL(url).pathname)?.[1]
    if (!id) throw new SandboxError('RECLAIM_FAILED', '没有拿到交付存储编号')
    const directory = join(store, id)
    const files = await indexDirectory(directory)
    return { id, manifest: manifest as Record<string, unknown>, directory, files, bytes: files.reduce((total, file) => total + file.size, 0) }
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

/* 不属于公开交付、但要随运行留存的文件：会话、取数结果与绑定、构建回执 */
export async function collectRecords(handle: SandboxHandle, directory: string, paths: string[]): Promise<StoredFile[]> {
  const files: StoredFile[] = []
  const budget = { bytes: 0, count: 0, limit: MAX_RECORD_BYTES }
  for (const path of paths) {
    files.push(...await extract(handle, directory, declaredPath(path, true), budget))
  }
  return files
}

/* 容器销毁后逐个回读：存放的每个字节都要与收集时一致 */
export async function verifyStored(files: StoredFile[]): Promise<{ files: number; bytes: number; mismatches: string[] }> {
  const mismatches: string[] = []
  let bytes = 0
  for (const file of files) {
    const data = await readFile(file.path).catch(() => null)
    if (!data || data.length !== file.size || sha256(data) !== file.sha256) mismatches.push(file.path)
    bytes += file.size
  }
  return { files: files.length, bytes, mismatches }
}

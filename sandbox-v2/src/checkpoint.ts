import { createHash, randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { chmod, mkdir, mkdtemp, open, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { collectRecords, verifyStored } from './collect.ts'
import type { SandboxHandle } from './sandbox.ts'

export interface CheckpointOwner {
  ownerId: string
  taskId: string
  attemptId: string
  image: string
}
export interface CheckpointRef extends CheckpointOwner {
  id: string
  digest: string
}
interface CheckpointFile {
  path: string
  size: number
  sha256: string
}
interface Manifest extends CheckpointOwner {
  schema: 'wechat-checkpoint/1'
  phase: 'writing'
  session: { sessionId: string; sessionFile: string }
  files: CheckpointFile[]
}
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const maxFile = 64 * 1024 * 1024
const maxSnapshot = 128 * 1024 * 1024
const maxFiles = 2000
const maxManifest = 2 * 1024 * 1024

function check(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new Error('报告检查点校验失败，' + detail)
}
function allowedPath(path: unknown): path is string {
  if (typeof path !== 'string' || path.length > 4096 || /[\\\x00-\x1f]/.test(path)) return false
  const parts = path.split('/')
  return ['.pi-sessions','wechat-report'].includes(parts[0]) && parts.length > 1 && parts.every(p => p && p !== '.' && p !== '..')
}
function checkManifest(m: Manifest) {
  check(m.schema === 'wechat-checkpoint/1' && m.phase === 'writing', '格式或业务阶段不符')
  check(Array.isArray(m.files) && m.files.length > 0 && m.files.length <= maxFiles, '文件数量异常')
  const seen = new Set<string>()
  let total = 0
  for (const f of m.files) {
    check(allowedPath(f.path) && !seen.has(f.path), '工作区路径无效或重复')
    check(/^[0-9a-f]{64}$/.test(f.sha256) && Number.isSafeInteger(f.size) && f.size >= 0 && f.size <= maxFile, '文件清单无效')
    total += f.size
    check(total <= maxSnapshot, '超过存储额度')
    seen.add(f.path)
  }
  const sessionPath = m.session?.sessionFile
  check(typeof m.session?.sessionId === 'string' && !!m.session.sessionId &&
    typeof sessionPath === 'string' && sessionPath.startsWith('/work/.pi-sessions/') &&
    sessionPath.endsWith('.jsonl') && seen.has(sessionPath.slice('/work/'.length)), '缺少登记的 Pi 会话')
  check(seen.has('wechat-report/report_binding.json'), '缺少取数结果绑定')
}

export async function saveWechatCheckpoint(
  store: string, owner: CheckpointOwner, session: Manifest['session'], frozen: SandboxHandle,
): Promise<CheckpointRef> {
  const parent = join(store, 'checkpoints')
  await mkdir(parent, { recursive: true, mode: 0o700 })
  const staging = await mkdtemp(join(parent, '.pending-'))
  const id = randomBytes(16).toString('hex')
  try {
    const root = join(staging, 'files')
    const files = await collectRecords(frozen, root, ['.pi-sessions','wechat-report'])
    check(!(await verifyStored(files)).mismatches.length, '收集后回读不一致')
    const manifest: Manifest = {
      ...owner, schema: 'wechat-checkpoint/1', phase: 'writing', session,
      files: files.map(f => ({ path: relative(root, f.path), size: f.size, sha256: f.sha256 })),
    }
    checkManifest(manifest)
    const bytes = Buffer.from(JSON.stringify(manifest))
    check(bytes.length <= maxManifest, '清单过大')
    await writeFile(join(staging, 'manifest.json'), bytes, { flag: 'wx', mode: 0o600, flush: true })
    await rename(staging, join(parent, id))
    return { ...owner, id, digest: digest(bytes) }
  } finally { await rm(staging, { force: true, recursive: true }) }
}

async function readRegular(path: string, sizeLimit: number): Promise<Buffer> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const st = await file.stat()
    check(st.isFile() && st.size <= sizeLimit && st.nlink === 1, '文件类型或大小异常')
    return await file.readFile()
  } finally { await file.close() }
}

/** 仅挂载已核对的副本。父级状态目录为 0700，容器获得的挂载点本身须让非 root 可读。 */
export async function restoreWechatCheckpoint(
  store: string, expected: Omit<CheckpointOwner,'attemptId'>, ref: CheckpointRef, inputDir: string,
): Promise<{ directory: string; session: Manifest['session'] }> {
  check(/^[0-9a-f]{32}$/.test(ref.id) && /^[0-9a-f]{64}$/.test(ref.digest), '存储引用无效')
  const parent = join(await realpath(store), 'checkpoints')
  check(await realpath(parent) === parent, '存储目录不符')
  const dir = join(parent, ref.id)
  check(await realpath(dir) === dir, '快照目录不符')
  const bytes = await readRegular(join(dir, 'manifest.json'), maxManifest)
  check(digest(bytes) === ref.digest, '清单摘要不符')
  const manifest: Manifest = JSON.parse(bytes.toString('utf8'))
  for (const key of ['ownerId','taskId','image'] as const) {
    check(expected[key] === ref[key] && expected[key] === manifest[key], '任务归属或镜像不符')
  }
  check(!!ref.attemptId && ref.attemptId === manifest.attemptId, '原执行标识不符')
  checkManifest(manifest)
  const source = join(dir, 'files')
  const destination = await mkdtemp(join(inputDir, 'checkpoint-'))
  try {
    const directories = new Set([destination])
    for (const f of manifest.files) {
      const path = join(source, f.path)
      check(await realpath(path) === path, '快照含链接')
      const data = await readRegular(path, f.size)
      check(data.length === f.size && digest(data) === f.sha256, '文件内容不符')
      const out = join(destination, f.path)
      await mkdir(dirname(out), { recursive: true, mode: 0o700 })
      for (let d = dirname(out); d !== destination; d = dirname(d)) directories.add(d)
      await writeFile(out, data, { flag: 'wx', mode: 0o600 })
      await chmod(out, 0o444)
    }
    for (const d of directories) await chmod(d, 0o755)
    return { directory: destination, session: manifest.session }
  } catch (error) {
    await rm(destination, { recursive: true, force: true })
    throw error
  }
}

export async function discardWechatCheckpoint(store: string, ref: CheckpointRef | null | undefined): Promise<void> {
  if (!ref || !/^[0-9a-f]{32}$/.test(ref.id)) return
  await rm(join(store, 'checkpoints', ref.id), { recursive: true, force: true })
}

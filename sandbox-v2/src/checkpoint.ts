import { createHash, randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { chmod, mkdir, mkdtemp, open, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { collectRecords, verifyStored, type StoredFile } from './collect.ts'
import { isNotFound } from './docker.ts'
import type { SandboxHandle } from './sandbox.ts'
import { readTar } from './tar.ts'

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
/* 快照的形状由技能声明：格式名、业务阶段、纳入快照的工作区根，以及其中必须存在的路径 */
export interface CheckpointShape {
  schema: string
  phase: string
  roots: string[]
  requires: string[]
}
interface CheckpointFile {
  path: string
  size: number
  sha256: string
}
interface Manifest extends CheckpointOwner {
  schema: string
  phase: string
  /* 最初的公众号快照没有这一项与 requires，按它当时固定的两个根处理 */
  roots?: string[]
  requires?: string[]
  session: { sessionId: string; sessionFile: string }
  files: CheckpointFile[]
}
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const maxFile = 64 * 1024 * 1024
const maxSnapshot = 128 * 1024 * 1024
const maxFiles = 2000
const maxManifest = 2 * 1024 * 1024
const SCHEMAS = new Set(['wechat-checkpoint/1', 'plaza-checkpoint/1'])
const LEGACY_ROOTS = ['.pi-sessions', 'wechat-report']
const LEGACY_REQUIRES = ['wechat-report/report_binding.json']
/* 快照里的路径只能是工作区下的普通相对路径：还原时要原样放进 shell 命令，所以字符集一并收紧 */
const SAFE_PATH = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/
const safeRoots = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.length <= 32 && value.every((item) => typeof item === 'string' && item.length <= 200 && SAFE_PATH.test(item) && !item.split('/').includes('..'))

function check(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new Error('任务检查点校验失败，' + detail)
}
function allowedPath(path: unknown, roots: string[]): path is string {
  if (typeof path !== 'string' || path.length > 4096 || /[\\\x00-\x1f]/.test(path)) return false
  const parts = path.split('/')
  return roots.some((root) => path === root || path.startsWith(`${root}/`)) && parts.every((p) => p && p !== '.' && p !== '..')
}
function checkManifest(m: Manifest): { roots: string[]; requires: string[] } {
  check(m && typeof m === 'object' && SCHEMAS.has(m.schema) && typeof m.phase === 'string', '格式或业务阶段不符')
  const roots = m.roots ?? LEGACY_ROOTS
  const requires = m.requires ?? LEGACY_REQUIRES
  check(safeRoots(roots) && Array.isArray(requires) && requires.length <= 32 && requires.every((item: unknown) => typeof item === 'string' && allowedPath(item, roots) && SAFE_PATH.test(item)), '快照根目录无效')
  check(Array.isArray(m.files) && m.files.length > 0 && m.files.length <= maxFiles, '文件数量异常')
  const seen = new Set<string>()
  let total = 0
  for (const f of m.files) {
    check(allowedPath(f.path, roots) && !seen.has(f.path), '工作区路径无效或重复')
    check(/^[0-9a-f]{64}$/.test(f.sha256) && Number.isSafeInteger(f.size) && f.size >= 0 && f.size <= maxFile, '文件清单无效')
    total += f.size
    check(total <= maxSnapshot, '超过存储额度')
    seen.add(f.path)
  }
  const sessionPath = m.session?.sessionFile
  check(typeof m.session?.sessionId === 'string' && !!m.session.sessionId &&
    typeof sessionPath === 'string' && sessionPath.startsWith('/work/.pi-sessions/') &&
    sessionPath.endsWith('.jsonl') && seen.has(sessionPath.slice('/work/'.length)), '缺少登记的 Pi 会话')
  check(requires.every((item) => seen.has(item)), '缺少检查点必需的文件')
  return { roots, requires }
}
/** 沙箱里这个路径下有没有普通文件。 */
async function present(handle: SandboxHandle, path: string): Promise<boolean> {
  const archive = await handle.exportWork(path).catch((error) => {
    if (isNotFound(error)) return null
    throw error
  })
  return archive !== null && readTar(archive).some((entry) => entry.type === 'file')
}

export async function saveCheckpoint(store: string, owner: CheckpointOwner, session: Manifest['session'], frozen: SandboxHandle, shape: CheckpointShape): Promise<CheckpointRef> {
  check(safeRoots(shape.roots) && shape.requires.every((item) => allowedPath(item, shape.roots) && SAFE_PATH.test(item)), '快照根目录无效')
  /* 声明里列出的根不一定都写出来了：必需的必须在，其余缺了就不收 */
  const roots: string[] = []
  for (const root of shape.roots) {
    const found = await present(frozen, root)
    check(found || !shape.requires.includes(root), `缺少检查点必需的文件：${root}`)
    if (found) roots.push(root)
  }
  const parent = join(store, 'checkpoints')
  await mkdir(parent, { recursive: true, mode: 0o700 })
  const staging = await mkdtemp(join(parent, '.pending-'))
  const id = randomBytes(16).toString('hex')
  try {
    const root = join(staging, 'files')
    const files: StoredFile[] = await collectRecords(frozen, root, roots)
    check(!(await verifyStored(files)).mismatches.length, '收集后回读不一致')
    const manifest: Manifest = {
      ...owner, schema: shape.schema, phase: shape.phase, roots, requires: shape.requires, session,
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

/** 仅挂载已核对的副本。父级状态目录为 0700，容器获得的挂载点本身须让非 root 可读。返回快照里登记的工作区根。 */
export async function restoreCheckpoint(
  store: string, expected: Omit<CheckpointOwner,'attemptId'>, ref: CheckpointRef, inputDir: string,
): Promise<{ directory: string; session: Manifest['session']; roots: string[] }> {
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
  const { roots } = checkManifest(manifest)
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
    return { directory: destination, session: manifest.session, roots }
  } catch (error) {
    await rm(destination, { recursive: true, force: true })
    throw error
  }
}

export async function discardCheckpoint(store: string, ref: CheckpointRef | null | undefined): Promise<void> {
  if (!ref || !/^[0-9a-f]{32}$/.test(ref.id)) return
  await rm(join(store, 'checkpoints', ref.id), { recursive: true, force: true })
}
/* 最初的入口名，任务 API 沿用它 */
export const discardWechatCheckpoint = discardCheckpoint

// Keep the original single-skill API for clients that wrote version-one report checkpoints.
export const restoreWechatCheckpoint = restoreCheckpoint
export function saveWechatCheckpoint(store: string, owner: CheckpointOwner, session: Manifest['session'], handle: SandboxHandle) {
  return saveCheckpoint(store, owner, session, handle, {schema:'wechat-checkpoint/1', phase:'writing', roots:LEGACY_ROOTS, requires:LEGACY_REQUIRES})
}

import { createHash } from 'node:crypto'
import { chmod, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pdfNote, processDocument, type PdfText } from './documents.ts'
import { MAX_UPLOADS, MAX_ATTACHMENT_BYTES, MAX_BATCH_BYTES, UPLOAD_EXTENSIONS } from '../../web/shared/uploadPolicy.ts'
import { QueueError } from './task-store.ts'

export interface Attachment {
  name: string
  dataBase64: string
}
export interface Materials {
  skills?: string[]
  attachments?: Attachment[]
  previousTaskId?: string
  /** Server-selected chat turns, oldest first. Not an external API field. */
  chatHistoryIds?: string[]
  model?: string
}
export interface Context extends Materials {
  history: { message: string; answer: string; runId: string; skill?: string }[]
}

export function attachmentsOf(value: unknown): Attachment[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > MAX_UPLOADS)
    throw new QueueError('INVALID', `最多上传 ${MAX_UPLOADS} 份附件`)
  const names = new Set<string>()
  let total = 0
  return value.map((item) => {
    const { name, dataBase64 } = item ?? {}
    if (
      typeof name !== 'string' ||
      !/^[^.\/\\\x00-\x1f][^\/\\\x00-\x1f]{0,140}\.[a-z0-9]+$/i.test(name) ||
      Buffer.byteLength(name) > 255 ||
      !UPLOAD_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext)) ||
      names.has(name) ||
      typeof dataBase64 !== 'string' ||
      !dataBase64 ||
      dataBase64.length > (MAX_ATTACHMENT_BYTES * 4) / 3 ||
      Buffer.from(dataBase64, 'base64').toString('base64') !== dataBase64
    )
      throw new QueueError('INVALID', '附件名称、大小或编码不合法')
    total += Buffer.byteLength(dataBase64, 'base64')
    if (total > MAX_BATCH_BYTES) throw new QueueError('INVALID', '附件合计超过 12 MiB')
    names.add(name)
    return { name, dataBase64 }
  })
}

/** Only restore known business files from previous, owner-checked, frozen runs. */
const retained: Record<string, string[]> = {
  'course-scheduling': ['problem.json', 'run/solutions.json', 'page.json'],
  'training-program-design': ['program.json'],
  'course-development': ['course.json'],
  'student-learning': ['learning-plan.json'],
  'industry-education-report': ['report.json'],
  'wechat-report': [
    'wechat-report/report_writing.json',
    'wechat-report/report_analysis.json',
    'wechat-report/plan.json',
    'wechat-report/report_data.json',
    'wechat-report/report_binding.json',
    'wechat-report/report_research.json',
  ],
}

export async function prepareMaterials(ctx: Context, skill: string, root: string, input: string, signal: AbortSignal) {
  const path = join(input, 'materials')
  const notes: string[] = []
  let mounted = false
  async function stage(name: string, bytes: Buffer) {
    const file = join(path, name)
    await mkdir(dirname(file), { recursive: true })
    for (let dir = dirname(file); dir !== input; dir = dirname(dir)) await chmod(dir, 0o755)
    await writeFile(file, bytes, { flag: 'wx' })
    await chmod(file, 0o444)
    mounted = true
  }
  if (ctx.history.length) {
    notes.push(
      '此前对话（仅供参考，区分用户原话与助手建议，按当前智能体和本轮要求执行）',
      JSON.stringify(ctx.history.map(({ message, answer, skill }) => ({ 用户: message, 智能体: skill, 助手: answer }))).slice(-32000),
    )
  }
  // Only a matching skill can restore its own business files and query records.
  const previous = ctx.history.findLast(turn => turn.skill === undefined || turn.skill === skill)
  if (previous) {
    const records = join(root, 'runs', previous.runId, 'records')
    const names = [...(retained[skill] || [])]
    const base = skill === 'wechat-report' ? 'wechat-report/data' : 'data'
    const queries = await readdir(join(records, base)).catch((e) => {
      if (e.code !== 'ENOENT') throw e
      return []
    })
    for (const id of queries) {
      if (!/^tq-[a-z0-9-]{1,80}$/i.test(id)) continue
      for (const name of ['result.json', 'manifest.json', 'evidence.json', 'summary.md'])
        names.push(join(base, id, name))
    }
    for (const name of names) {
      const data = await readFile(join(records, name)).catch((e) => {
        if (e.code !== 'ENOENT') throw e
      })
      if (data) {
        await stage(name, data)
        notes.push('上轮文件 ' + name)
      }
    }
  }
  // Reuse only host-extracted text in this user's verified history. Never read a cache from /work.
  async function readPdf(bytes: Buffer): Promise<PdfText> {
    const key = 'pdf-v1-' + createHash('sha256').update(bytes).digest('hex') + '.json'
    const own = join(dirname(input), 'extracted')
    for (const { runId } of [...ctx.history].reverse()) {
      const cache = await readFile(join(root, 'runs', runId, 'extracted', key), 'utf8').catch(() => null)
      if (cache) return JSON.parse(cache)
    }
    const result = await processDocument('pdf', bytes, signal)
    if (!result.skipped.length) {
      await mkdir(own, { recursive: true, mode: 0o700 })
      await writeFile(join(own, key), JSON.stringify(result), { mode: 0o600 })
    }
    return result
  }
  let budget = 24000
  for (const file of ctx.attachments || []) {
    signal.throwIfAborted()
    const bytes = Buffer.from(file.dataBase64, 'base64')
    await stage('uploads/' + file.name, bytes)
    notes.push('用户材料 ' + JSON.stringify('uploads/' + file.name))
    if (/\.pdf$/i.test(file.name) && budget > 0) {
      try {
        const result = await readPdf(bytes)
        const note = pdfNote(file.name, result, Math.min(16000, budget))
        budget -= note.length
        notes.push(note)
      } catch (e) {
        notes.push(e instanceof Error ? e.message : 'PDF 提取失败')
      }
    }
  }
  return { notes: notes.join('\n'), mounts: mounted ? [{ hostPath: path, target: '/input/materials' }] : [] }
}

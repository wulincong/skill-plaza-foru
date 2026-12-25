import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { cp, mkdir, open, readFile, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { MAX_ATTACHMENT_BYTES, MAX_BATCH_BYTES } from '../../shared/uploadPolicy.ts'
import { TaskStore, TERMINAL_STATUSES, type TaskEvent } from '../../../sandbox-v2/src/task-store.ts'
import { loadSkillRegistry } from '../../../sandbox-v2/src/skill-registry.ts'
import { publishDelivery } from './delivery.ts'
import type { ExecutionStep } from '../../shared/execution.ts'
import type { RunRecord, UsageRound } from './traceExport.ts'

const ownerFor = (session: string) => 'chat:' + createHash('sha256').update(session).digest('hex')
const root = process.env.PLAZA_TASK_STATE_DIR || join(homedir(), '.local/state/plaza-sandbox-v2/queue')
let store: TaskStore | undefined
function queue() {
  return (store ??= TaskStore.open(root))
}
export const sandboxEnabled = process.env.PLAZA_CHAT_RUNTIME === 'runsc'
const registered = sandboxEnabled ? await loadSkillRegistry() : null
export function chatAvailable(skill: string) {
  return !registered || skill === 'general' || registered.get(skill)?.hidden === false
}
export const sandboxHealth = () => (sandboxEnabled ? { runtime: 'runsc', ...queue().readiness() } : undefined)

/** Before live step capture only terminal tool events were recorded. Do not
 * infer arguments, time spans or purpose from their position in the queue. */
export function restoreTaskSteps(events: TaskEvent[]): ExecutionStep[] | undefined {
  const steps: ExecutionStep[] = []
  const tools: ExecutionStep['tools'] = []
  for (const {kind, payload, seq} of events) {
    if (kind === 'task.execution') {
      const {index, step} = payload as { index:number; step:ExecutionStep }
      if (Number.isSafeInteger(index) && index >= 0 && index <= steps.length) steps[index] = step
    } else if (kind === 'task.tool') {
      const {tool, isError} = (payload ?? {}) as {tool?:unknown; isError?:unknown}
      if (typeof tool !== 'string' || typeof isError !== 'boolean') continue
      tools.push({ id:'event-' + seq, tool, state:isError ? 'failed' : 'completed' })
    }
  }
  if (steps.length) return steps
  if (tools.length) return [{ thinking:[], tools }]
}

export function sandboxHistory(session: string, taskId: string) {
  if (!sandboxEnabled) return
  const db = queue()
  if (!db.get(ownerFor(session), taskId)) return
  return restoreTaskSteps(db.events(taskId))
}

/** Never mount the old host workspace. Copy just explicitly selected ordinary uploads. */
export async function loadUpload(workspace: string, path: string) {
  const name = basename(path)
  if (path !== 'uploads/' + name || !name || name.startsWith('.') || name.includes('\\')) throw Error('附件路径无效')
  const file = resolve(workspace, path)
  if ((await realpath(file)) !== file) throw Error('附件路径无效')
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const info = await handle.stat()
    if (!info.isFile() || info.nlink !== 1 || info.size > MAX_ATTACHMENT_BYTES) throw Error('附件不是可读取的普通文件')
    return { name, dataBase64: (await handle.readFile()).toString('base64') }
  } finally {
    await handle.close()
  }
}

/** Only the Web server chooses which successful turns belong to this account.
 * Never trust task references supplied by a chat client. */
export function chatHistoryIds(runs: RunRecord[], session: string, scope: string) {
  return runs.flatMap(run => run.clientSessionId === session && run.outcome === 'success' && run.sandboxTaskId &&
    run.accountScope === scope
    ? [run.sandboxTaskId] : []).slice(-16)
}

/** A failed run cannot be a parent. Recover only its original uploads for
 * the same account and session, never its work files or model output. */
export function attachmentRetry(runs: RunRecord[], session: string, scope: string | undefined, message: string) {
  if (!scope) return
  const recent = runs.slice(-16)
  const source = recent.findLast(r => r.attachmentFiles?.length || r.attachments?.length ||
    (r.outcome === 'success' && (r.recoveredAttachmentsFrom || r.resumeSourceId)))
  if (!source?.sandboxTaskId || source.clientSessionId !== session ||
      !['error','timeout','aborted'].includes(source.outcome)) return
  if (source.accountScope !== scope) return
  // Older releases may have already answered “only a filename” successfully.
  // Only reattach on a retry or explicit reference, not an unrelated new request.
  if (/(?:别|不要|不用|忽略|不再).{0,12}(?:继续|上次|之前|附件|简历|pdf)/i.test(message)) return
  if (!/继续|重试|再试|重来|重新|接着|上次|之前|刚才|刚刚|这份|该附件|原附件|原文件|retry|continue/i.test(message)) return
  return source
}

export function retryUploads(db: TaskStore, session: string, skill: string, taskId: string) {
  const owner = ownerFor(session)
  const task = db.get(owner, taskId)
  if (!task || task.skill !== skill || !['failed','cancel_requested','cancelled','interrupted'].includes(task.status))
    throw Error('无法确认上次任务的附件归属，请重新上传。')
  const files = db.submittedAttachments(owner, taskId)
  if (!files.length) throw Error('上次任务的附件已不可用，请重新上传。')
  return files
}

interface ChatInput {
  skills?: string[]
  skill: string
  session: string
  requestId: string
  text: string
  model: string
  workspace: string
  attachments: { path: string }[]
  previousTaskId?: string
  chatHistoryIds?: string[]
  retryUpload?: { taskId: string; sourceSkill: string }
  signal: AbortSignal
  deliveries: string
  baseUrl: string
  event: (event: TaskEvent) => void
  submitted: (id: string) => void
}

export async function queuedChat(input: ChatInput) {
  const db = queue()
  const ownerId = ownerFor(input.session)
  const attachments = !input.attachments.length && input.retryUpload
    ? retryUploads(db, input.session, input.retryUpload.sourceSkill, input.retryUpload.taskId) : []
  let batch = 0
  for (const file of input.attachments) {
    input.signal.throwIfAborted()
    const upload = await loadUpload(input.workspace, file.path)
    batch += Buffer.byteLength(upload.dataBase64, 'base64')
    if (batch > MAX_BATCH_BYTES) throw Error('本轮附件合计不能超过 12 MB')
    attachments.push(upload)
  }
  input.signal.throwIfAborted()
  if (!db.readiness().ready) throw Error('沙箱执行服务尚未就绪，请稍后重试。')
  const { task } = db.submit({
    ownerId,
    skill: input.skill,
    skills: input.skills,
    requestId: input.requestId,
    requestText: input.text,
    attachments,
    previousTaskId: input.previousTaskId,
    chatHistoryIds: input.chatHistoryIds,
    model: input.model,
  })
  input.submitted(task.id)
  let cursor = 0
  let lastLive = Date.now()
  try {
    for (;;) {
      input.signal.throwIfAborted()
      const current = db.get(ownerId, task.id)
      if (!current) throw Error('任务不存在')
      if (current.lastSeq > cursor)
        for (const event of db.events(task.id, cursor)) {
          input.event(event)
          cursor = event.seq
        }
      if (TERMINAL_STATUSES.includes(current.status)) {
        const result = current.result
        if (!result || !current.runId || current.status !== 'succeeded' || result.sandbox?.runtime !== 'runsc') {
          if (result?.errors.some((e) => e.includes('模型服务请求失败 HTTP')))
            throw Error('所选模型服务未接受请求，请检查模型配置或选择其他模型。')
          if (result?.turn.reason === 'output_limit')
            throw Error('模型达到单次输出上限，未能完成回答。请发送“继续，先给出关键结论”，或缩小本次任务范围。')
          throw Error(current.error === 'incomplete' ? '任务未生成符合要求的成品。' : '沙箱任务未通过执行或交付检查。')
        }
        const run = join(root, 'runs', current.runId)
        const rounds: UsageRound[] = []
        const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, totalTokens: 0 }
        for (const line of (await readFile(join(run, 'events.jsonl'), 'utf8')).trim().split('\n')) {
          if (!line) continue
          const event = JSON.parse(line)
          if (event.role !== 'assistant' || !event.usage) continue
          const u = event.usage
          const values = {
            inputTokens: Number(u.input || 0),
            outputTokens: Number(u.output || 0),
            cacheReadTokens: Number(u.cacheRead || 0),
            totalTokens: Number(u.totalTokens || 0),
          }
          for (const k of Object.keys(usage) as (keyof typeof usage)[]) usage[k] += values[k]
          rounds.push({
            ...values,
            round: rounds.length + 1,
            provider: result.model.provider,
            model: result.model.modelId,
            contextTokens: values.totalTokens,
            contextWindowTokens: null,
            contextUsageRatio: null,
            contextWindowSource: 'provider_metadata_unavailable',
          })
        }
        const delivery = result.delivery
        let records = join(run, 'records')
        if (input.skill === 'wechat-report' && delivery) {
          // The report library only accepts workspaces it owns. Never copy Pi sessions.
          const archive = join(dirname(input.workspace), 'archive-' + current.runId)
          await mkdir(dirname(archive), { recursive: true, mode: 0o700 })
          await mkdir(archive, { mode: 0o700 })
          for (const item of ['report-turn.json', 'wechat-report']) {
            await cp(join(records, item), join(archive, item), { recursive: true, force: false, errorOnExist: true })
          }
          records = archive
        }
        const base = { result, usage, rounds, records }
        if (!delivery) return { ...base, links: {} }
        if (!/^[a-f0-9]{32}$/.test(delivery.id)) throw Error('交付编号无效')
        const folder = join(root, 'deliveries', delivery.id)
        const metadata = JSON.parse(await readFile(join(folder, 'metadata.json'), 'utf8'))
        const links = publishDelivery(
          folder,
          {
            web: metadata.web.map((page: { name: string; entry: string }, i: number) => ({
              name: page.name,
              entry: page.entry,
              directory: 'web/' + i,
            })),
            files: metadata.files.map((f: { name: string; stored: string }) => ({
              name: f.name,
              path: 'files/' + f.stored,
            })),
          },
          input.deliveries,
          input.baseUrl,
        )
        return { ...base, links }
      }
      const { ageMs, staleAfterMs } = db.readiness()
      if (ageMs !== null && ageMs >= 0 && ageMs < staleAfterMs) lastLive = Date.now()
      if (Date.now() - lastLive > 30000) throw Error('沙箱执行服务心跳中断，已申请取消任务。')
      await delay(350, undefined, { signal: input.signal })
    }
  } catch (error) {
    try {
      db.requestCancel(ownerId, task.id)
    } catch {
      /* Already terminal. */
    }
    throw error
  }
}

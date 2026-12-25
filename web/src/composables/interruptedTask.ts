import type { ExecutionStep } from '../../shared/execution'
import { readChatFrames, type ChatEvent } from './useChatApi.ts'
import type { BackgroundChat } from '../../shared/backgroundChat'
import { accountFetch } from './browserHistory.ts'
import type { ChatAttachment, ChatModelId } from './useChatApi'
import type { RunListItem } from '../data/runs'

/** Selection in this tab. The server tracks every active conversation independently. */
export interface ChatSubmission {
  skills?: string[]
  sessionId: string
  requestId: string
  text: string
  skill: string
  model?: ChatModelId
  taskTitle?: string
  attachments?: ChatAttachment[]
  answerTo?: string
  resumeOf?: string
}

export function newRequestId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
}

const KEY = 'skill-plaza:in-flight-chat'

export function saveSubmission(task: ChatSubmission | null) {
  try {
    if (task) sessionStorage.setItem(KEY, JSON.stringify(task))
    else sessionStorage.removeItem(KEY)
  } catch { /* Browser storage can be disabled. Server history remains available. */ }
}

export function readSubmission(): ChatSubmission | null {
  try {
    const task = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    return task && typeof task.text === 'string' && typeof task.skill === 'string' &&
      typeof task.sessionId === 'string' && /^[a-f0-9]{32}$/.test(task.requestId) ? task : null
  } catch { return null }
}

type Selection = Pick<ChatSubmission, 'sessionId' | 'requestId'>
function taskUrl(task: Selection, action: 'status' | 'interrupt' | 'execution') {
  return '/api/conversations/session/' + encodeURIComponent(task.sessionId) + '/' + action + '/' + encodeURIComponent(task.requestId)
}

export async function activeChats(): Promise<BackgroundChat[]> {
  const res = await accountFetch('/api/conversations/active', { cache:'no-store', signal:AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error('任务列表暂时不可用')
  return (await res.json()).active
}

export async function submissionStatus(task: Selection): Promise<
  | { state:'active'; task:BackgroundChat; execution?:ExecutionStep[] }
  | { state:'settling' | 'saved' | 'missing'; latest?:RunListItem; retryId?:string }
> {
  const res = await accountFetch(taskUrl(task, 'status'), { cache:'no-store', signal:AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error('暂时无法读取任务状态。')
  return res.json()
}

export async function subscribeExecution(
  task: Selection, signal: AbortSignal, receive: (event: Extract<ChatEvent, {type:'execution'}>) => void,
) {
  const response = await accountFetch(taskUrl(task, 'execution'), {cache:'no-store', signal})
  if (!response.ok || !response.body) return
  await readChatFrames(response.body, event => {
    if (!signal.aborted && event.type === 'execution') receive(event)
  })
}

export async function interruptSubmission(task: Selection) {
  const res = await accountFetch(taskUrl(task, 'interrupt'), { method:'POST', signal:AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error('停止请求未确认，请稍后重试。')
}

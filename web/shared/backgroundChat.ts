/** Only returned to the browser that submitted this turn. No workspace paths or tool arguments. */
export interface BackgroundChat {
  skills?: string[]
  sessionId: string
  requestId: string
  runId: string
  skill: string
  title: string
  text: string
  startedAt: number
  answerTo?: string
  previousRunId?: string
  model?: string
  state: 'starting' | 'queued' | 'running' | 'saving' | 'stopping'
  tools: number
  executionVersion?: number
}

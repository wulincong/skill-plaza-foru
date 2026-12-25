import { createHash } from 'node:crypto'
import type { RunRecord } from './traceExport.ts'

/** Only the server computes this value from the verified platform identity.
 * It is a namespace, never a credential. Legacy IDs require an explicit transfer. */
export function accountScope(ownerId: string) {
  return 'usr-' + createHash('sha256').update(ownerId).digest('hex').slice(0, 32) + '-'
}

const scopedId = /^usr-[a-f0-9]{32}-[a-zA-Z0-9_-]{1,180}$/
export function privateSessionId(raw: unknown, scope: string, history: () => RunRecord[]) {
  if (typeof raw !== 'string') return null
  if (raw.startsWith('usr-')) return scopedId.test(raw) && raw.startsWith(scope) ? raw : null
  // Explicitly transferred sessions keep their original workspace and queue owner.
  if (/^[a-zA-Z0-9_-]{1,217}$/.test(raw) &&
      history().some(run => run.clientSessionId === raw && ownsRun(run, scope))) return raw
  if (/^web-[a-f0-9]{32}-/.test(raw) || !/^[a-zA-Z0-9_-]{1,180}$/.test(raw)) return null
  return scope + raw
}

export function ownsRun(run: RunRecord, scope: string) {
  return !!scope && run.accountScope === scope
}

export function ownsDelivery(run: RunRecord, scope: string, id: string, web: boolean) {
  if (!ownsRun(run, scope)) return false
  const links = web ? run.webLinks : run.downloads
  const prefix = web ? '/p/' + id + '/' : '/api/deliveries/' + id + '/files/'
  return links?.some(link => {
    try { return new URL(link.url, 'http://localhost').pathname.startsWith(prefix) }
    catch { return false }
  }) ?? false
}

export function conversationItem(r: RunRecord) {
  const {
    runId,
    clientSessionId,
    ts,
    skill,
    engine,
    promptDigest,
    taskTitle,
    userMessage,
    outcome,
    durationMs,
    requestId,
    question,
    tokenUsage,
    webLinks,
    downloads,
    archived,
  } = r
  return {
    runId,
    clientSessionId: clientSessionId || runId,
    ...(r.skills ? {skills:r.skills} : {}),
    userMessage,
    requestId,
    ts,
    skill,
    engine,
    promptDigest,
    taskTitle,
    outcome,
    durationMs,
    question,
    webLinks,
    downloads,
    archived,
    tokenUsage: { provider: tokenUsage?.provider, model: tokenUsage?.model },
    files: { html: Boolean(r.files?.html), pdf: Boolean(r.files?.pdf) },
  }
}

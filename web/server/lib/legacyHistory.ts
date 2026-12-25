import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TRACES_DIR, readIndex, rewriteIndex } from './traceExport.ts'
import { accountScope } from './browserHistory.ts'
import type { PlatformProfile } from './unifiedAuth.ts'

const pendingFile = join(TRACES_DIR, '.history-transfer.json')
const phoneDigest = (salt: string, phone: string) => createHash('sha256').update(salt + ':' + phone).digest('hex')
const environment = () => process.env.PLAZA_ENV === 'test' ? 'test' : 'prod'

/** Local maintenance only. Stage the exact pre-account snapshot, never future rows. */
export function stageLegacyTransfer(phone: string) {
  if (!/^1\d{10}$/.test(phone)) throw Error('请从标准输入提供目标账号的完整手机号。')
  const rows = readIndex()
  const legacy = rows.filter(r => !r.accountScope)
  if (!legacy.length || legacy.some(r => !/^[a-zA-Z0-9_-]{1,217}$/.test(r.clientSessionId) || r.clientSessionId.startsWith('usr-'))) {
    throw Error('没有可迁移的旧记录，或存在需要手工核对的会话编号。')
  }
  const batch = 'pending-' + randomBytes(16).toString('hex')
  const backup = join(TRACES_DIR, '.' + batch + '.backup')
  const salt = randomBytes(32).toString('hex')
  const options = { mode: 0o600, flag: 'wx' }
  writeFileSync(backup, readFileSync(join(TRACES_DIR, 'index.jsonl')), options)
  writeFileSync(pendingFile, JSON.stringify({ batch, salt, env:environment(), target:phoneDigest(salt, phone) }), options)
  for (const row of legacy) row.accountScope = batch
  rewriteIndex(rows)
  return { sessions:new Set(legacy.map(r => r.clientSessionId)).size, runs:legacy.length, backup }
}

/** Invoked synchronously after a successful platform profile check, never from
 * request fields. The first match permanently replaces the batch with the
 * immutable platform identity. A recycled phone can never claim it again. */
export function bindLegacyHistory(profile: PlatformProfile) {
  if (!existsSync(pendingFile)) return
  const { batch, env, salt, target } = JSON.parse(readFileSync(pendingFile, 'utf8'))
  const phone = profile.phone.trim().replace(/^(?:\+86|0086)/, '')
  if (env !== environment() || !/^pending-[a-f0-9]{32}$/.test(batch) ||
      !/^1\d{10}$/.test(phone) || phoneDigest(salt, phone) !== target) return
  const scope = accountScope(`unified:${env}:${profile.id}`)
  const rows = readIndex()
  if (!rows.length) throw Error('迁移索引不可读')
  for (const row of rows) {
    if (row.accountScope !== batch) continue
    row.accountScope = scope
    row.executionOwner = scope
  }
  rewriteIndex(rows)
  unlinkSync(pendingFile)
}

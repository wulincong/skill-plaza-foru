import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { restoreWechatCheckpoint, saveWechatCheckpoint } from '../src/checkpoint.ts'

test('冻结文件保留 Pi 会话，恢复前核对原任务、镜像及文件摘要', async t => {
  const root = await mkdtemp(join(tmpdir(), 'plaza-checkpoint-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const work = join(root, 'work')
  const source = '.pi-sessions/native/session.jsonl'
  const binding = 'wechat-report/report_binding.json'
  for (const path of [source, binding]) {
    await mkdir(dirname(join(work, path)), { recursive: true })
    await writeFile(join(work, path), '{}\n')
  }
  const owner = { ownerId: 'A', taskId: 'task-1', attemptId: 'first', image: 'pinned-image' }
  const session = { sessionId: 's1', sessionFile: '/work/' + source }
  const frozen = { exportWork: async path => execFileSync('tar', ['-C', work, '-cf', '-', path]) }
  const ref = await saveWechatCheckpoint(root, owner, session, frozen)
  const { directory, session: restored } = await restoreWechatCheckpoint(root, owner, ref, root)
  assert.deepEqual(restored, session)
  assert.equal(await readFile(join(directory, source), 'utf8'), '{}\n')
  assert.equal((await stat(join(directory, '.pi-sessions/native'))).mode & 0o777, 0o755)
  assert.equal((await stat(join(directory, source))).mode & 0o777, 0o444)
  for (const [key, value] of [['taskId','other'],['ownerId','B'],['image','different']]) {
    await assert.rejects(restoreWechatCheckpoint(root, { ...owner, [key]: value }, ref, root), /归属或镜像/)
  }
  await assert.rejects(restoreWechatCheckpoint(root, owner, { ...ref, attemptId: 'later' }, root), /原执行标识/)
  await writeFile(join(root, 'checkpoints', ref.id, 'files', binding), '[]\n')
  await assert.rejects(restoreWechatCheckpoint(root, owner, ref, root), /文件内容/)
})

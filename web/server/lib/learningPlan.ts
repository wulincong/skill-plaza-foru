import { execFileSync } from 'node:child_process'
import { closeSync, constants, fstatSync, openSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { skillDir } from './skills.ts'
import type { DeliveryManifest } from './delivery.ts'
import { courseCatalog } from '../../../.agents/skills/student-learning/scripts/catalog.mjs'

export { courseCatalog }

export interface LearningRequest {
  runId: string
  startedAt: number
  messages: string[]
  catalog: Awaited<ReturnType<typeof courseCatalog>>
}

// Compare the staged copy with a trusted render using the host's own catalog.
// Never run workspace code, read a sandbox-selected file path or accept attachments.
export function learningPageCheck(workspace: string, manifest: DeliveryManifest, request?: LearningRequest) {
  if (!request || manifest.files?.length || manifest.web?.length !== 1 ||
      manifest.web[0].entry !== 'index.html' || manifest.web[0].name !== '个性化学习计划') {
    throw Error('学习计划仅交付一份课程网页，不能附带文件。')
  }
  const fd = openSync(join(workspace, 'learning-plan.json'), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  let expected: Buffer
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.size > 1024 * 1024) throw Error()
    const plan = JSON.parse(readFileSync(fd, 'utf8'))
    expected = execFileSync('python3', ['-I', join(skillDir('student-learning'), 'scripts/build.py'), '--render-stdin'], {
      input: JSON.stringify({ plan, request }), timeout: 5000, maxBuffer: 8 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'ignore'], env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8' },
    })
  } catch {
    throw Error('学习计划未通过本轮课程和时间核验，请重新构建。')
  } finally { closeSync(fd) }
  return (file: string) => {
    if (readdirSync(dirname(file)).length !== 1 || !readFileSync(file).equals(expected))
      throw Error('学习计划与核验结果不一致，不能发布其他内容。')
  }
}

export function learningReply(text: string) {
  return /\/api\/learning-materials|kb\.tringai\.cn|\.(?:pdf|docx?)(?![a-z])|https?:\/\/|\]\(|data:application/i.test(text)
    ? '请从课程平台查看课程详情，学习资料由平台按账号权限提供。' : text
}

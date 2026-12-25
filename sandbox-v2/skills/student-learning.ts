import { courseCatalog } from '../../.agents/skills/student-learning/scripts/catalog.mjs'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { learningPageCheck } from '../../web/server/lib/learningPlan.ts'
import type { SkillHooks } from '../src/skill-registry.ts'

export const hooks: SkillHooks = {
  async verify(staging, records, manifest) {
    const request = JSON.parse(await readFile(join(records, '.learning-request.json'), 'utf8'))
    const check = learningPageCheck(records, manifest, request)
    check(join(staging, manifest.web![0].directory, 'index.html'))
  },
  async prepare(ctx) {
    return {
      '.learning-request.json': JSON.stringify({
        runId: ctx.runId,
        startedAt: ctx.startedAt,
        messages: [ctx.requestText],
        catalog: await courseCatalog(),
      }),
    }
  },
}

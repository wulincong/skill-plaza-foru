import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { industryDelivery } from '../../web/server/lib/reportParse.ts'
import { checkReportWebEntry } from '../../web/server/lib/reportWeb.ts'
import type { SkillHooks } from '../src/skill-registry.ts'

export const hooks: SkillHooks = {
  async delivery(records) {
    const input = JSON.parse(await readFile(join(records, 'industry-report-input.json'), 'utf8'))
    return industryDelivery(records, input.runId, undefined, input.message)
  },
  async verify(staging, _records, manifest) {
    const source = manifest.files!.find((f) => f.name === '结构化报告')!
    const report = JSON.parse(await readFile(join(staging, source.path), 'utf8'))
    for (const page of manifest.web ?? [])
      checkReportWebEntry(join(staging, page.directory, page.entry), report.metrics)
  },
}

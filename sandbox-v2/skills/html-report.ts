import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { readWorkspaceHtmlReport, validateCompleteHtmlReport } from '../../web/server/lib/htmlReport.ts'
import { HTML_REPORT_CONTRACTS } from '../../web/server/lib/skills.ts'
import type { SkillHooks } from '../src/skill-registry.ts'

export const hooks: SkillHooks = {
  async verify(staging, records) {
    const dir = join(staging, 'report-site')
    const entries = await readdir(dir)
    if (
      entries.length !== 1 ||
      entries[0] !== 'index.html' ||
      !(await readFile(join(dir, 'index.html'))).equals(await readFile(join(records, 'report.html')))
    ) {
      throw Error('发布网页与已核验报告不一致')
    }
  },
  async delivery(records) {
    const report = readWorkspaceHtmlReport(records)
    if (!report.found) {
      if (report.error) throw Error(report.error)
      return
    }
    const { skill } = JSON.parse(await readFile(join(records, 'task-input.json'), 'utf8'))
    const contract = HTML_REPORT_CONTRACTS[skill]
    const validation = validateCompleteHtmlReport(report.html, contract)
    if (!validation.pass) throw Error(validation.errors.join('；'))
    const headings = [...report.html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) =>
      m[1].replace(/<[^>]*>/g, '').trim(),
    )
    if (headings.join('|') !== contract.sections.join('|')) throw Error('报告章节与约定不一致，请检查标题和顺序')
    return { web: [{ name: '报告', directory: 'report-site', entry: 'index.html' }] }
  },
}

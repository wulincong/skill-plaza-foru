import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadSkillRegistry } from '../src/skill-registry.ts'

/** Replay a specified set of test receipts. Never auto-select the most recent success. */
async function review(ids) {
  const root = join(homedir(), '.local/state/plaza-sandbox-v2/test-queue')
  const registry = await loadSkillRegistry()
  const remaining = new Set(registry.listed().map((s) => s.id))
  const json = async (file) => JSON.parse(await readFile(file, 'utf8'))
  for (const id of ids) {
    assert.match(id, /^run-[a-z0-9]+-[0-9a-f]+$/)
    const run = join(root, 'runs', id)
    const receipt = await json(join(run, 'run.json'))
    const { skill, sandbox, readback, delivery, turn } = receipt
    assert.ok(remaining.delete(skill), '重复或非公开智能体')
    assert.equal(receipt.runId, id)
    assert.equal(sandbox.runtime, 'runsc')
    assert.equal(sandbox.readonlyRootfs, true)
    assert.equal(sandbox.user, '65532:65532')
    assert.equal(sandbox.piExitStatus, 0)
    assert.deepEqual(readback.mismatches, [])
    assert.ok(receipt.gateway.modelRequests > 0)
    if (skill === 'resume-police' || skill === 'ai-interview') {
      assert.equal(receipt.outcome, 'answered')
      if (skill === 'resume-police') {
        assert.match(turn.finalText, /18/)
        assert.match(turn.finalText, /3/)
        assert.match(receipt.prompt, /（OCR）/)
      } else {
        assert.match(turn.finalText, /复盘/)
        assert.match(turn.finalText, /请求编号|请求号/)
      }
      console.log(skill, id, '回答已核对')
      continue
    }
    assert.equal(receipt.outcome, 'delivered')
    assert.match(delivery.id, /^[a-f0-9]{32}$/)
    const dir = join(root, 'deliveries', delivery.id)
    const meta = await json(join(dir, 'metadata.json'))
    assert.ok(meta.web.length)
    for (const [i, page] of meta.web.entries()) {
      assert.ok(page.paths.includes(page.entry))
      for (const name of page.paths) {
        assert.ok(name.split('/').every((segment) => segment && !segment.startsWith('.')))
        const bytes = await readFile(join(dir, 'web', String(i), name))
        if (name === page.entry) {
          assert.ok(bytes.length)
          if (skill === 'career-guidance') for (const term of ['夜班', '排班', '核实']) assert.ok(bytes.includes(term))
          if (['career-guidance', 'tech-forecast'].includes(skill))
            assert.ok(bytes.equals(await readFile(join(run, 'records/report.html'))))
        }
      }
    }
    const files = new Map()
    const manifest = !meta.files.length || skill === 'wechat-report' ? {} : await json(join(run, 'records/delivery.json'))
    for (const file of meta.files) {
      assert.match(file.stored, /^[0-9]+(\.[a-z0-9]+)?$/i)
      const bytes = await readFile(join(dir, 'files', file.stored))
      assert.ok(bytes.length)
      const source = manifest.files?.find((f) => f.name === file.name)
      if (source?.sha256) assert.equal(createHash('sha256').update(bytes).digest('hex'), source.sha256)
      files.set(source ? basename(source.path) : file.filename, bytes)
    }
    if (['training-program-design', 'course-development'].includes(skill)) {
      assert.deepEqual(JSON.parse(files.get('validation.json')).errors, [])
      if (skill === 'training-program-design') {
        assert.equal(files.get('program.docx').subarray(0, 2).toString(), 'PK')
        const pack = JSON.parse(files.get('t05-package.json'))
        assert.ok(pack.tasks.length && pack.capabilityIndex && pack.evidenceIndex)
      } else {
        const course = JSON.parse(files.get('course.json'))
        const forms = course.assessmentPlan.forms
        assert.equal(
          forms.reduce((s, f) => s + f.weight, 0),
          100,
        )
        assert.ok(course.knowledgePoints.every((k) => forms.some((f) => f.points.includes(k.id))))
      }
    }
    if (skill === 'course-scheduling') {
      const { plans } = await json(join(run, 'records/run/solutions.json'))
      assert.equal(plans.length, 3)
      assert.ok(
        plans.every((p) => p.verified && !p.metrics.conflicts && !p.unplaced.length && p.metrics.placedHours === 190),
      )
      assert.ok([...files.keys()].some((f) => f.endsWith('.xlsx')))
      assert.ok([...files.values()].some((data) => data.includes('BEGIN:VEVENT')))
    }
    if (skill === 'industry-education-report')
      assert.ok(['report.json', 'report.md', 'validation.json', 'review.md'].every((f) => files.has(f)))
    if (skill === 'wechat-report')
      assert.ok([...files.values()].some((data) => data.subarray(0, 2).toString() === 'PK'))
    console.log(skill, id, '网页', meta.web.length, '下载', meta.files.length)
  }
  assert.deepEqual([...remaining], [], '缺少公开智能体的验收回执')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await review(process.argv.slice(2))

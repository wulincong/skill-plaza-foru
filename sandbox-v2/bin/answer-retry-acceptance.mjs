// Opt-in live test. Only this test process caps the model response to provoke
// stopReason=length. No production settings, gateway or queue are changed.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { processDocument } from '../src/documents.ts'
import { runSkill } from '../src/runner.ts'
import { loadSkillRegistry } from '../src/skill-registry.ts'

const fixture = String.raw`\documentclass[UTF8]{ctexart}
\begin{document}
软件测试实习简历：本人负责校园商城支付功能的测试，编写了 23 条用例，提交 7 份缺陷工单，没有参与修复。
\end{document}`
const { pdf } = await processDocument('latex', Buffer.from(fixture))
const spec = (await loadSkillRegistry()).get('resume-police')
const store = await mkdtemp(join(tmpdir(), 'plaza-answer-retry-'))
const upstream = globalThis.fetch
try {
  for (const alwaysLimit of [false, true]) {
    const levels = []
    globalThis.fetch = (url, init) => {
      if (!String(url).endsWith('/chat/completions')) return upstream(url, init)
      const data = JSON.parse(init.body.toString())
      levels.push(data.thinking?.type)
      if (alwaysLimit || levels.length === 1) data.max_tokens = 1
      return upstream(url, { ...init, body:JSON.stringify(data) })
    }
    const { outcome, turn } = await runSkill({
      spec, store, model:'deepseek-flash',
      requestText:'仅从简历中提取用例数量和缺陷工单数量，直接回复两个数字及单位。',
      context:{ history:[], attachments:[{ name:'样例.pdf', dataBase64:pdf }] },
    })
    console.log({ alwaysLimit, outcome, reason:turn.reason, levels, chars:turn.finalText.length })
    assert.ok(levels.length >= 2)
    assert.equal(levels[1], 'disabled')
    if (alwaysLimit) {
      assert.equal(levels.length, 2)
      assert.equal(outcome, 'incomplete')
      assert.equal(turn.reason,'output_limit')
      assert.equal(turn.finalText,'')
    } else {
      assert.equal(outcome, 'answered')
      assert.match(turn.finalText,/23/)
      assert.match(turn.finalText,/7/)
    }
  }
} finally {
  globalThis.fetch = upstream
  await rm(store, { recursive:true, force:true })
}

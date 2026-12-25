import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contextSettings, windows, guardCompaction } from '../runtime/context-policy.mjs'

test('sandbox models use a strict half-window threshold and preserve a recent tail', () => {
  for (const [id, size] of Object.entries(windows)) {
    const settings = contextSettings(id).compaction
    assert.equal(settings.enabled, true)
    assert.equal(size - settings.reserveTokens, size / 2)
    assert.ok(settings.keepRecentTokens < size / 2)
  }
  assert.deepEqual(contextSettings('other/model'), {})
})

test('first threshold summary survives resume and does not disable emergency compaction', () => {
  const ctx = {model:{contextWindow:131072}}
  const event = { reason:'threshold', preparation:{tokensBefore:65537}, branchEntries:[] }
  assert.equal(guardCompaction(event, ctx), undefined)
  event.branchEntries.push({type:'compaction'})
  assert.deepEqual(guardCompaction(event, ctx), {cancel:true})
  for (const reason of ['manual','overflow']) assert.equal(guardCompaction({...event, reason}, ctx), undefined)
  event.preparation.tokensBefore = 120000
  assert.equal(guardCompaction(event, ctx), undefined)
})

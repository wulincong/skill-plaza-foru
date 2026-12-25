// Pi triggers when projected tokens > contextWindow - reserveTokens.
export const windows = {
  'deepseek/deepseek-flash': 131072,
  'deepseek/deepseek-v4-pro': 131072,
  'youcai/youcai': 262144,
}

export function contextSettings(model) {
  const size = windows[model]
  if (!size) return {}
  return { compaction: { enabled:true, reserveTokens:size / 2, keepRecentTokens:16384 } }
}

// A restored Pi branch carries its own compaction marker. Do not keep summarizing
// the same long turn. Preserve normal near-limit, overflow and manual recovery.
export function guardCompaction(event, ctx) {
  if (event.reason !== 'threshold' || !ctx.model?.contextWindow) return
  if (event.preparation.tokensBefore > ctx.model.contextWindow - 16384) return
  if (event.branchEntries.some(entry => entry.type === 'compaction')) return { cancel:true }
}

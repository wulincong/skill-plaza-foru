import { readFileSync } from 'node:fs'
import { requestedRegion } from '../../scripts/report-request.mjs'
import { validateRequest } from '../../scripts/talent-data/core.mjs'
import { SECTION_METRICS } from '../../.agents/skills/wechat-report/scripts/collect_data.mjs'

type Region = { level: string; name?: string; province?: string }
type Industry = { id: string; name: string }
const catalogFile = new URL('../../.agents/skills/talent-data-query/data/position-catalog.json', import.meta.url)
const catalog: Industry[] = JSON.parse(readFileSync(catalogFile, 'utf8')).industries
const regionCatalog: (Region & { aliases?: string[] })[] = JSON.parse(readFileSync(new URL('../../scripts/data/report-regions.json', import.meta.url), 'utf8')).regions

/** Resolve exact catalogue aliases within the authorized level before checking filters or issuing SQL. */
export function canonicalTalentRequest(scope: WechatScope | undefined, input: unknown) {
  const request = validateRequest(input)
  const target = scope?.region
  if (!target || target.level === 'national') return request
  const place = regionCatalog.find(r => r.level === target.level && r.name === target.name && (!target.province || r.province === target.province))
  const parent = target.province && regionCatalog.find(r => r.level === 'province' && r.name === target.province)
  for (const cohort of request.cohorts) {
    const region = cohort.filters.region
    if (region.level !== target.level) continue
    if (place?.aliases?.includes(region.name)) region.name = target.name
    if (parent && parent.aliases?.includes(region.province)) region.province = target.province
  }
  return request
}
const reportMetrics = Object.values(SECTION_METRICS).flat()
export interface WechatScope {
  region?: Region
  industries: Industry[]
  allIndustries: boolean
}

function positiveMention(text: string, name: string): boolean {
  let pos = text.indexOf(name)
  while (pos !== -1) {
    const prefix = text.slice(0, pos).split(/[，。,；;\n]/).at(-1) ?? ''
    if (!/(?:不要|排除|不含|不包括|不考虑|不分析|别做|不需要)(?:再|分析|统计|查询|使用|选择|看|做|的|按|该|整个|全部|和|与|及|、|\s)*$/.test(prefix)) return true
    pos = text.indexOf(name, pos + name.length)
  }
  return false
}

export function wechatScope(text: string): WechatScope {
  const request = text.replace(/\bAI\b/gi, '人工智能')
  const { region } = requestedRegion(request)
  const industries: Industry[] = []
  let rest = request
  // 先识别长名称，避免其中的短名称单独获得新的数据权限。
  const mentioned = catalog.filter(i => request.includes(i.name)).sort((a, b) => b.name.length - a.name.length)
  for (const row of mentioned) {
    if (positiveMention(rest, row.name)) industries.push(row)
    rest = rest.replaceAll(row.name, ' ')
  }
  const allIndustries = mentioned.length === 0 && ['全行业','不限产业','不限行业','所有行业'].some(term => positiveMention(request, term))
  return { region, industries, allIndustries }
}

export function validateTalentScope(scope: WechatScope | undefined, command: string, call: { args?: unknown; request?: unknown }, allowedMetrics: readonly string[] = reportMetrics): boolean {
  if (!scope?.region) return false
  if (command === 'resolve') {
    const args = call.args
    if (!Array.isArray(args)) return false
    if (args[1] === 'region') return [scope.region.name, scope.region.province].includes(args[3])
    return args[1] === 'industry' && scope.industries.some(i => i.name === args[3])
  }
  const req = validateRequest(call.request)
  if (req.output.previewRows || req.output.exports.length || !req.metrics.every((m: string) => allowedMetrics.includes(m))) return false
  const allowed = scope.region
  return req.cohorts.every(({ filters }: { filters: { region: Region; industries: { id: string }[] } }) => {
    const region = filters.region
    if (region.level !== allowed.level) return false
    if (region.level !== 'national' && region.name !== allowed.name) return false
    if (region.level === 'city' && region.province !== allowed.province) return false
    if (scope.allIndustries) return true
    return filters.industries.length > 0 && filters.industries.every(row => scope.industries.some(i => i.id === row.id))
  })
}

export function permitsTalent(...args: Parameters<typeof validateTalentScope>): boolean {
  try { return validateTalentScope(...args) } catch { return false }
}

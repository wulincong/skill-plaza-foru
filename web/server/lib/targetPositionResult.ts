type Check = (value: any, path: string) => void
const requireValue = (ok: unknown, path: string) => { if (!ok) throw Error(path) }
const str: Check = (v, p) => requireValue(typeof v === 'string' && v.trim() && v.length <= 800, p)
const score: Check = (v, p) => requireValue(Number.isInteger(v) && v >= 0 && v <= 100, p)
const oneOf = (...values: string[]): Check => (v, p) => requireValue(values.includes(v), p)
const list = (check: Check, min: number, max: number): Check => (v, p) => {
  requireValue(Array.isArray(v) && v.length >= min && v.length <= max, p)
  v.forEach((item: any, i: number) => check(item, p + '.' + i))
}
const shape = (checks: Record<string, Check>): Check => (v, p) => {
  requireValue(v && typeof v === 'object' && !Array.isArray(v), p)
  requireValue(Object.keys(v).length === Object.keys(checks).length, p)
  for (const [key, check] of Object.entries(checks)) check(v[key], p + '.' + key)
}
const texts = (min: number, max: number) => list(str, min, max)
const levels = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED']
const levelAliases = new Map([
  ['初级', 'BEGINNER'], ['中级', 'INTERMEDIATE'], ['高级', 'ADVANCED'],
])
const domains = ['tools', 'technical', 'quality', 'general', 'management']
const groups = ['创新开拓', '基本素质', '人际互动', '团队管理', '学习能力', '抗压能力']
const checkDraft = shape({
  educationRequirement: str, experienceRequ: str,
  trainingOrientation: oneOf('核心', '拓展', '观察'), inclusionBasis: texts(1, 3),
  relatedCompanies: texts(2, 5), positionGroup: str, occupationName: str,
  mainResponsibilities: texts(3, 5), dailyWorkContent: texts(3, 5),
  professionalBackground: texts(1, 6), professionalSkills: texts(4, 8),
  softwareTools: texts(2, 6), personalQualities: texts(3, 5), certifications: texts(0, 3),
  positionCategory: str, positionType: str,
  typicalTasks: list(shape({
    taskName: str, taskDescription: str, taskType: oneOf('研发设计', '生产作业', '测试检验', '运行维护', '服务支持', '综合管理'),
    taskRequirements: texts(1, 6), workScenario: str, workObjects: texts(1, 6), workTools: texts(1, 8),
    keyOperationPoints: texts(1, 6), safetyAndQualityStandards: texts(1, 6),
    workProcess: list(shape({ stepName: str, operationDescription: str, output: str }), 3, 5),
  }), 3, 5),
  conclusion: str, advice: texts(1, 6),
  fitSettings: shape({
    overallTarget: score, evaluationRequirements: str,
    domains: shape(Object.fromEntries(domains.map(key => [key, shape({ target: score, weight: score })]))),
  }),
  abilities: list(shape({
    name: str, description: str, category: oneOf('KNOWLEDGE', 'PROFESSIONAL_SKILL', 'GENERAL_SKILL', 'QUALITY_ATTITUDE'),
    targetLevel: oneOf(...levels),
    levels: list(shape({
      level: oneOf(...levels), responsibilityComplexity: str, skillDepth: str,
      decisionAutonomy: str, assessmentCriteria: str, gradingBasis: str, knowledgeNames: texts(1, 6),
    }), 3, 3),
  }), 4, 6),
  requirementGroups: list(shape({ groupName: oneOf(...groups), percentage: score }), 6, 6),
})

export const draftInstructions = `
只输出 JSON 对象。不要输出工具调用、命令或解释。键必须精确符合如下结构（将类型占位替换为具体内容）：
{
 educationRequirement, experienceRequ, trainingOrientation: 核心|拓展|观察, inclusionBasis: string[1~3],
 relatedCompanies: string[2~5], positionGroup, occupationName,
 mainResponsibilities: string[3~5], dailyWorkContent: string[3~5], professionalBackground: string[1~6],
 professionalSkills: string[4~8], softwareTools: string[2~6], personalQualities: string[3~5],
 certifications: string[0~3], positionCategory, positionType,
 typicalTasks: [{taskName, taskDescription, taskType: 研发设计|生产作业|测试检验|运行维护|服务支持|综合管理,
 taskRequirements: string[1~6], workScenario, workObjects: string[1~6], workTools: string[1~8],
 keyOperationPoints: string[1~6], safetyAndQualityStandards: string[1~6],
 workProcess: [{stepName, operationDescription, output}] (3~5 步)}] (3~5 项),
 conclusion, advice: string[1~6],
 fitSettings: {overallTarget: 整数, evaluationRequirements, domains: {
 tools: {target: 整数, weight: 整数}, technical: 同结构, quality: 同结构, general: 同结构, management: 同结构}},
 abilities: [{name, description, category: KNOWLEDGE|PROFESSIONAL_SKILL|GENERAL_SKILL|QUALITY_ATTITUDE,
 targetLevel: BEGINNER|INTERMEDIATE|ADVANCED, levels: [{level: BEGINNER|INTERMEDIATE|ADVANCED, responsibilityComplexity, skillDepth,
 decisionAutonomy, assessmentCriteria, gradingBasis, knowledgeNames: string[1~6]}] (三个英文枚举各一)}] (4~6 项),
 requirementGroups: [{groupName, percentage: 整数}] (创新开拓、基本素质、人际互动、团队管理、学习能力、抗压能力各一)
}
未指定的值是非空字符串，分数和权重为 0~100 整数，五个 weight 合计 100。
注意：abilities、requirementGroups 和 fitSettings 是三个同级顶层键。fitSettings 只包含 overallTarget、evaluationRequirements、domains 三个键。
`

function normalizeLevel(entry: any, key: 'targetLevel' | 'level') {
  const canonical = levelAliases.get(entry?.[key])
  if (canonical) entry[key] = canonical
}

export function parseDraft(response: string) {
  const draft = JSON.parse(response.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i, '$1'))
  // Some model responses nest these two sections under fitSettings.
  // Recover only this unambiguous shape and validate the complete draft afterward.
  const settings = draft?.fitSettings
  if (settings && !Array.isArray(settings) && typeof settings === 'object') {
    for (const key of ['abilities', 'requirementGroups']) {
      if (Object.hasOwn(settings, key) && !Object.hasOwn(draft, key)) {
        draft[key] = settings[key]
        delete settings[key]
      }
    }
  }
  if (Array.isArray(draft?.abilities)) {
    for (const ability of draft.abilities) {
      normalizeLevel(ability, 'targetLevel')
      if (Array.isArray(ability?.levels)) {
        for (const level of ability.levels) normalizeLevel(level, 'level')
      }
    }
  }
  checkDraft(draft, 'draft')
  requireValue(Object.values(draft.fitSettings.domains).reduce<number>((sum, v: any) => sum + v.weight, 0) === 100, 'fitSettings.domains.weight')
  requireValue(new Set(draft.requirementGroups.map((g: any) => g.groupName)).size === 6, 'requirementGroups')
  requireValue(new Set(draft.abilities.map((a: any) => a.name)).size === draft.abilities.length, 'abilities.name')
  for (const ability of draft.abilities) {
    requireValue(new Set(ability.levels.map((v: any) => v.level)).size === 3, 'abilities.levels')
  }
  return draft
}

export function formatPosition(input: any, chain: any, node: string, draft: any, metrics: any, stamp: string) {
  const { abilities, conclusion, advice, ...content } = draft
  const knowledge = new Map<string, string>()
  const key = input.targetPositionId
  const cultivation = {
    positionId: key,
    abilities: abilities.map((ability: any, i: number) => ({
      ...ability, abilityId: 'demo-' + key + '-ability-' + (i + 1),
      levels: ability.levels.map(({ knowledgeNames, ...level }: any) => {
        const knowledgeSupport = [...new Set<string>(knowledgeNames)].map(knowledgeName => {
          if (!knowledge.has(knowledgeName)) knowledge.set(knowledgeName, 'demo-' + key + '-kp-' + (knowledge.size + 1))
          return { knowledgeId: knowledge.get(knowledgeName), knowledgeName, supportStatus: 'PENDING_REVIEW' }
        })
        return { ...level, prerequisites: [], standardRevision: 1,
          requiredKnowledgeIds: knowledgeSupport.map(k => k.knowledgeId), knowledgeSupport }
      }),
    })),
    knowledgeOptions: [...knowledge].map(([knowledgeName, knowledgeId]) => ({ knowledgeId, knowledgeName })),
  }
  const [y, m] = stamp.slice(0, 7).split('-').map(Number)
  const monthlyPositionDemand = Array.from({ length: 12 }, (_, i) => {
    const month = new Date(Date.UTC(y, m - 13 + i, 1)).toISOString().slice(0, 7)
    return { month, count: String(metrics.months[i]) }
  })
  return {
    ...content, positionName: input.positionName, targetPositionId: key,
    industryChainName: chain.name, industryChainNodeName: node,
    annualPositionDemandCount: String(metrics.annual), annualDemandCompanyCount: String(metrics.companies),
    courseKnowledgeCoverageRate: metrics.coverage, demandYoy: metrics.yoy,
    requQuantity: metrics.annual, salaryRange: metrics.salary, demandLevel: metrics.demandLevel,
    updateTime: stamp, monthlyPositionDemand, cultivation,
    fiveDim: {
      demand: { tag: '模拟需求' + metrics.demandLevel, color: 'blue', val: `月均 ${Math.round(metrics.annual / 12)} · 全国模拟需求量 ${metrics.annual}` },
      salary: { tag: '参考薪资', color: 'blue', val: metrics.salary },
      match: { tag: '模拟覆盖率', color: 'blue', val: `课程知识点覆盖率 ${metrics.coverage}%（模拟）` },
      exp: { tag: content.experienceRequ, color: 'blue', val: '可结合实习与项目实训评估' },
      edu: { tag: content.educationRequirement, color: 'blue', val: '结合专业培养方案核对' },
      overall: '待论证', overallColor: 'orange', conclusion, advice,
    },
  }
}

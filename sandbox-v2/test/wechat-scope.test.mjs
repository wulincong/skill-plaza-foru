import assert from 'node:assert/strict'
import test from 'node:test'
import { permitsTalent, wechatScope } from '../src/wechat-scope.ts'

test('公众号只接收任务地区、产业和汇总指标，职教子样本沿用同一外层范围', () => {
  const scope = wechatScope('广东省人工智能产业人才需求，供高职院校专业负责人阅读')
  const cohort = { id: 'all', filters: { region: { level: 'province', name: '广东省' }, industries: [{ id: '26', includeDescendants: true }] } }
  const vocational = structuredClone(cohort)
  vocational.id = 'vocational'
  vocational.filters.education = ['GAOZHI']
  const valid = { schema: 'talent-query/1', sourceId: 'talent-main', cohorts: [cohort, vocational], metrics: ['positions.count'], output: { previewRows: 0, exports: [] } }
  const works = request => permitsTalent(scope, 'query', { request })
  assert(works(valid))
  assert.deepEqual(wechatScope('广东省，不分析机器人，统计人工智能产业').industries.map(i => i.name), ['人工智能'])
  assert.equal(wechatScope('广东省全行业，排除人工智能').allIndustries, false)
  for (const modify of [
    r => { r.cohorts[1].filters.region.name = '江苏省' },
    r => { r.cohorts[0].filters.industries = [] },
    r => { r.cohorts[0].filters.industries[0].id = '15' },
    r => { r.metrics = ['outside-the-skill'] },
    r => { r.output.previewRows = 10 },
    r => { r.output.exports = ['csv'] },
  ]) {
    const changed = structuredClone(valid)
    modify(changed)
    assert.equal(works(changed), false)
  }
  assert.equal(permitsTalent(undefined, 'query', {request:valid}), false)
  assert.equal(permitsTalent(scope, 'resolve', {args:['--kind','industry','--name','机器人']}),false)
})

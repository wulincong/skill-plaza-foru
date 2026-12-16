import { createRouter, createWebHistory, createWebHashHistory } from 'vue-router'
import HomePage from '../pages/HomePage.vue'
import SkillsPage from '../pages/SkillsPage.vue'
import ExperiencePage from '../pages/ExperiencePage.vue'
import UsePage from '../pages/UsePage.vue'
import { publishedSkill, publishedSkills, refreshCatalog } from '../composables/catalog'
import { adminRoutes } from '../admin/routes'
import DetailPage from '../pages/DetailPage.vue'
import MissingPage from '../pages/MissingPage.vue'
import { configOf } from '../data/useTaskConfigs'

const routes = [
  { path: '/', name: 'home', component: HomePage, meta: { title: '产教融合智能体广场', nav: '' } },
  { path: '/agents', name: 'skills', component: SkillsPage, meta: { title: '产教融合智能体广场', nav: 'skills' } },
  { path: '/skills', redirect: '/agents' },
  { path: '/catalog', redirect: '/agents' },
  { path: '/agent/:slug', name: 'detail', component: DetailPage, meta: { nav: 'skills' } },
  { path: '/skill/:slug', redirect: { name: 'detail' } },
  { path: '/experience', name: 'experience', component: ExperiencePage, meta: { title: '在线对话 · 产教融合智能体广场', nav: 'experience' } },
  { path: '/use/:slug?', name: 'use', component: UsePage, props: true, meta: { nav: 'skills' } },
  { path: '/runs/:runId?', component: MissingPage, beforeEnter: (to: import('vue-router').RouteLocationNormalized) => {
    location.replace('/admin/runs' + (to.params.runId ? '/' + encodeURIComponent(String(to.params.runId)) : ''))
    return false
  } },
  { path: '/docs/:slug?/:topic?', name: 'skillDocs', component: () => import('../pages/SkillDocsPage.vue'), meta: { nav: 'guide' } },
  { path: '/guide', redirect: '/docs/guide' },
  { path: '/target-position-test', name: 'targetPositionTest', component: () => import('../pages/TargetPositionTestPage.vue'), meta: { title: '目标岗位接口测试' } },
  { path: '/unavailable', name: 'unavailable', component: MissingPage, meta: { title: '智能体暂不可用 · 产教融合智能体广场' } },
  { path: '/:pathMatch(.*)*', name: 'missing', component: MissingPage, meta: { title: '没有这个地址 · 产教融合智能体广场', nav: 'skills' } },
]

const adminPath = /^\/admin(?:\/|$)/.test(location.pathname)
const router = createRouter({
  history: adminPath ? createWebHistory('/admin') : createWebHashHistory(),
  routes: adminPath ? adminRoutes : routes,
  scrollBehavior(to) {
    if (to.name === 'skillDocs' && to.hash) {
      document.getElementById(to.hash.slice(1))?.scrollIntoView()
      return false
    }
    return { top: 0 }
  },
})

/* 已注册但没有任务表单的技能直接进入对话，避免回落到其他技能的表单。 */
router.beforeEach(async (to, from) => {
  if (adminPath) return
  if (to.name === 'experience' && to.query.skill !== undefined) {
    const { skill, ...query } = to.query
    return { name: 'experience', query: { ...query, agent: query.agent ?? skill }, hash: to.hash, replace: true }
  }
  if (['home', 'skills', 'use', 'detail', 'experience', 'skillDocs'].includes(String(to.name)) &&
    (to.name !== from.name || to.path !== from.path || to.query.agent !== from.query.agent)) {
    await refreshCatalog()
    const requested = to.name === 'experience' ? to.query.agent : to.name === 'use' || to.name === 'detail' ? to.params.slug : ''
    if (requested && (typeof requested !== 'string' || !publishedSkill(requested))) return '/unavailable'
    if (to.name === 'use' && !requested) {
      const first = publishedSkills.value[0]
      return first ? { name: 'use', params: { slug: first.slug } } : '/agents'
    }
  }
  const slug = typeof to.params.slug === 'string' ? to.params.slug : ''
  if (to.name === 'use' && slug && !configOf(slug)) {
    return { name: 'experience', query: { ...to.query, agent: slug } }
  }
})

router.afterEach(to => {
  if (to.name === 'detail') {
    const slug = typeof to.params.slug === 'string' ? to.params.slug : ''
    const skill = publishedSkill(slug)
    document.title = (skill ? skill.name + ' · ' : '') + '产教融合智能体广场'
  } else if (to.name === 'use') {
    const slug = typeof to.params.slug === 'string' ? to.params.slug : ''
    const skill = publishedSkill(slug)
    document.title = (skill ? '任务配置 · ' + skill.name : '任务配置') + ' · 产教融合智能体广场'
  } else if (to.meta.title) {
    document.title = to.meta.title as string
  }
})

export default router

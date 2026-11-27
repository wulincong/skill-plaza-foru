<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import docAvailability from 'virtual:skill-doc-availability'
import { catOf, audOf, FEATURES } from '../data/skills'
import { publishedSkill } from '../composables/catalog'
import { configOf } from '../data/useTaskConfigs'
import Icon from '../components/Icon.vue'
import Codebox from '../components/Codebox.vue'
import FeaturePreview from '../components/FeaturePreview.vue'

const route = useRoute()
const slug = computed(() => (typeof route.params.slug === 'string' ? route.params.slug : ''))
const skill = computed(() => publishedSkill(slug.value))

const returnTo = computed(() => {
  const raw = typeof route.query.return === 'string' ? route.query.return : ''
  return raw && /^#\/(?:\?|$|catalog|skills|agents)/.test(raw) ? raw : '#/agents'
})

const cat = computed(() => (skill.value ? catOf(skill.value.categoryId) : undefined))
const audiences = computed(() =>
  skill.value ? skill.value.audiences.map(id => audOf(id).name).join('、') : '',
)
const feature = computed(() => (skill.value ? FEATURES.find(f => f.slug === skill.value!.slug) : undefined))

const pad2 = (i: number) => String(i + 1).padStart(2, '0')
</script>

<template>
  <section class="page">
    <div v-if="skill" class="wrap wrap-read" id="detail-content">
      <nav class="crumb" aria-label="面包屑">
        <a :href="returnTo">全部智能体</a><Icon name="chev" :size="14" />
        <RouterLink :to="{ name: 'skills', query: { category: skill.categoryId } }">{{ cat!.name }}</RouterLink><Icon name="chev" :size="14" />
        <span class="cur">{{ skill.name }}</span>
      </nav>

      <header class="detail-head">
        <div class="detail-title">
          <span class="card-pic" :style="{ width: '46px', height: '46px' }">
            <Icon :name="cat!.id" :size="25" />
          </span>
          <div>
            <h1>{{ skill.name }}</h1>
            <p class="card-id">{{ skill.identifier }}</p>
          </div>
        </div>
        <p class="detail-summary">{{ skill.summary }}</p>
        <div class="detail-actions">
          <RouterLink class="btn btn-primary" :to="{ name: 'use', params: { slug: skill.slug } }">
            在线运行<Icon name="arrow" :size="15" />
          </RouterLink>
          <RouterLink v-if="docAvailability[skill.slug] === true" class="btn btn-quiet"
            :to="{ name: 'skillDocs', params: { slug: skill.slug } }">使用指南</RouterLink>
          <RouterLink class="btn btn-quiet" to="/docs/guide">API 接入指南</RouterLink>
          <span class="detail-actions-note">{{ configOf(skill.slug) ? '填写任务信息后开始对话。' : '在对话中说明任务要求和可用资料。' }}</span>
        </div>
        <div class="meta-row">
          <div class="meta-item"><span class="meta-k">智能体标识</span><code class="meta-v">{{ skill.slug }}</code></div>
          <div class="meta-item"><span class="meta-k">适用角色</span><span class="meta-v">{{ audiences }}</span></div>
        </div>
      </header>

      <section v-if="skill.introduction" class="block" v-reveal="40">
        <h2 class="block-title">智能体简介</h2>
        <p class="block-note detail-introduction">{{ skill.introduction }}</p>
      </section>

      <section class="block" v-reveal="60">
        <h2 class="block-title">交付内容</h2>
        <ul class="out-list">
          <li v-for="(item, i) in skill.outputs" :key="item" class="out-item"><span class="idx">{{ pad2(i) }}</span>{{ item }}</li>
        </ul>
        <div
          v-if="feature"
          class="feature-preview detail-preview"
          :style="{ '--art': `var(--cat-${cat!.id})`, '--art-soft': `var(--cat-${cat!.id}-soft)` }"
        >
          <FeaturePreview :feature="feature" detail />
        </div>
      </section>

      <section class="block" v-reveal="120">
        <h2 class="block-title">任务示例</h2>
        <Codebox label="示例提示词" :text="skill.minimalInput" message="示例提示词已复制" />
      </section>

      <section class="block" v-reveal="180">
        <h2 class="block-title">使用条件</h2>
        <div class="conds">
          <div class="cond-box">
            <h3>数据与资料</h3>
            <ul><li v-for="d in skill.dependencies" :key="d">{{ d }}</li></ul>
          </div>
          <div class="cond-box is-limit">
            <h3>适用范围</h3>
            <ul><li v-for="d in skill.limitations" :key="d">{{ d }}</li></ul>
          </div>
        </div>
      </section>

      <div class="detail-foot">
        <a class="btn btn-quiet" :href="returnTo"><Icon name="back" :size="15" />返回列表</a>
      </div>
    </div>

    <div v-else class="wrap wrap-read">
      <div class="empty">
        <svg class="ic" width="34" height="34" aria-hidden="true"><use href="#i-none" /></svg>
        <h2>智能体当前不可用</h2>
        <RouterLink class="btn btn-primary" to="/agents">返回产教融合智能体广场</RouterLink>
      </div>
    </div>
  </section>
</template>

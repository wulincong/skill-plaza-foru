<script setup lang="ts">
import { computed } from 'vue'
import { publishedSkill, publishedSkills } from '../composables/catalog'
import HeroSection from '../components/HeroSection.vue'
import FeatureStack from '../components/FeatureStack.vue'
import SkillCard from '../components/SkillCard.vue'
import HowItWorks from '../components/HowItWorks.vue'

const featured = ['industry-education-report', 'training-program-design', 'course-development']
const agents = computed(() => [
  ...featured.map(publishedSkill).filter(agent => agent !== undefined),
  ...publishedSkills.value.filter(agent => !featured.includes(agent.slug)),
])
</script>

<template>
  <section class="page page-catalog">
    <HeroSection :agents="agents" />
    <FeatureStack />

    <div class="wrap">
      <div class="section-head" v-reveal>
        <h2>智能体推荐</h2>
        <p>查看各智能体适用的任务、所需材料和交付内容。</p>
      </div>

      <div class="grid" id="home-recs">
        <SkillCard v-for="(skill, i) in agents" :key="skill.slug" v-reveal="i * 60" :skill="skill" />
      </div>

      <p class="rec-more" v-reveal="240">
        <RouterLink class="text-btn" to="/agents">按角色和业务分类浏览 →</RouterLink>
      </p>
    </div>

    <HowItWorks />
  </section>
</template>

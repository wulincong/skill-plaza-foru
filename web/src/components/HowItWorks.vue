<script setup lang="ts">
const steps = [
  {
    no: '1',
    title: '选择智能体',
    desc: '按角色或业务分类浏览，查看任务示例和交付内容。',
  },
  {
    no: '2',
    title: '准备任务资料',
    desc: '根据使用指南填写任务要求，上传所需资料。',
  },
  {
    no: '3',
    title: '提交并查看结果',
    desc: '在对话中查看回答与交付文件。自己的应用也可通过 API 提交任务。',
  },
]
</script>

<template>
  <section class="how-sec">
    <div class="wrap">
      <div class="section-head" v-reveal>
        <h2>三步开始使用</h2>
      </div>

      <div class="how-grid">
        <div v-for="(step, i) in steps" :key="step.no" class="how-card" v-reveal="i * 90">
          <span class="how-no">{{ step.no }}</span>
          <h3 class="how-title">{{ step.title }}</h3>
          <p class="how-desc">{{ step.desc }}</p>
        </div>
      </div>

      <p class="how-more" v-reveal="300">
        <RouterLink class="text-btn" to="/docs/guide">还有疑问？查看完整使用指南 →</RouterLink>
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()
</script>

<template>
  <section class="page">
    <div class="wrap wrap-read">
      <div class="empty">
        <svg class="ic" width="34" height="34" aria-hidden="true"><use href="#i-none" /></svg>
        <h2>{{ route.name === 'unavailable' ? '智能体当前不可用' : '未找到页面' }}</h2>
        <RouterLink class="btn btn-primary" to="/agents">返回产教融合智能体广场</RouterLink>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CourseGraphTestPage from './CourseGraphTestPage.vue'
import CoursePackageTestPage from './CoursePackageTestPage.vue'
import CourseMapTestPage from './CourseMapTestPage.vue'
import CourseStandardsTestPage from './CourseStandardsTestPage.vue'
import CourseOverviewTestPage from './CourseOverviewTestPage.vue'
import TargetPositionTestPage from './TargetPositionTestPage.vue'
const route = useRoute()
const router = useRouter()
const selected = computed(() => ['target-position','course-standards','course-map','course-package','course-graph'].includes(String(route.query.type)) ? String(route.query.type) : 'course-overview')
const types = [{id:'course-overview',name:'课程概览'}, {id:'course-standards',name:'课程标准管理'}, {id:'course-map',name:'课程地图'}, {id:'course-package',name:'岗位课程包'}, {id:'course-graph',name:'关联图谱'}, {id:'target-position',name:'目标岗位'}]
function select(id: string) { void router.replace({name:'dataGenerationTest',query:{type:id}}) }
</script>
<template>
  <section>
    <h1 class="generation-title">数据生成测试</h1>
    <div class="generation-tabs" role="tablist" aria-label="生成类型">
      <button v-for="item in types" :id="'tab-'+item.id" :key="item.id" role="tab" :aria-selected="selected === item.id" aria-controls="generation-panel" :class="{active:selected === item.id}" @click="select(item.id)">{{ item.name }}</button>
    </div>
    <div id="generation-panel" role="tabpanel" :aria-labelledby="'tab-'+selected">
      <CourseOverviewTestPage v-if="selected === 'course-overview'" />
      <CourseStandardsTestPage v-else-if="selected === 'course-standards'" />
      <CourseMapTestPage v-else-if="selected === 'course-map'" />
      <CoursePackageTestPage v-else-if="selected === 'course-package'" />
      <CourseGraphTestPage v-else-if="selected === 'course-graph'" />
      <TargetPositionTestPage v-else />
    </div>
  </section>
</template>
<style scoped>
.generation-title { font-size:30px; letter-spacing:-.03em; margin:0 0 18px; }
.generation-tabs { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:24px; }
.generation-tabs button { border:1px solid var(--line-edge); border-radius:var(--r-ctl); padding:9px 18px; background:var(--surface-card); color:var(--ink-body); cursor:pointer; }
.generation-tabs button.active { background:var(--brand); color:var(--brand-on); border-color:transparent; }
.generation-tabs button:focus-visible { outline:2px solid var(--sk-blue); outline-offset:2px; }
</style>

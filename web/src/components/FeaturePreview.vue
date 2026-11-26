<script setup lang="ts">
import { type Feature } from '../data/skills'
import Icon from './Icon.vue'

withDefaults(defineProps<{ feature: Feature; detail?: boolean }>(), { detail: false })
</script>

<template>
  <div class="foru-window">
    <span class="fw-dots" aria-hidden="true"><i></i><i></i><i></i></span>
    <span>交付示意</span>
  </div>
  <div class="preview-frame">
    <div class="preview-topline"><strong>{{ feature.title }}</strong></div>
    <div class="preview-inner">
      <!-- 产业决策报告 -->
      <div v-if="feature.id === 'industry'" class="report-preview">
        <aside class="report-sidebar"><span>产业概况</span><span>岗位需求</span><span>专业建设</span><span>实训建议</span></aside>
        <div class="report-page">
          <h3>新能源汽车专业建设报告</h3>
          <p>对照平台岗位库中的招聘要求和院校实训条件，研判专业建设方向。</p>
          <table class="report-table">
            <thead><tr><th>分析内容</th><th>资料来源</th></tr></thead>
            <tbody>
              <tr><td>岗位与任职要求</td><td>平台岗位库</td></tr>
              <tr><td>课程与实训基础</td><td>院校培养方案</td></tr>
              <tr><td>实训项目调整</td><td>招聘说明与实训条件</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 课程开发 -->
      <template v-else-if="feature.id === 'teaching'">
        <div class="mini-website">
          <div>
            <h3>工业机器人<br>现场调试实训</h3>
            <p>典型工作任务与教学模块</p>
            <span class="mini-pill">对照岗位能力要求</span>
          </div>
          <svg viewBox="0 0 360 310" aria-hidden="true"><use href="#foru-scene-ai" /></svg>
        </div>
        <div class="mini-entry-row"><span>课程大纲</span><span>实训任务书</span><span>考核要求</span></div>
      </template>

      <!-- AI 面试练习 -->
      <template v-else-if="feature.id === 'interview'">
        <div class="video-stage">
          <div>
            <span>岗位与简历分析</span><br>
            <strong>一次一题<br>根据回答追问</strong>
          </div>
          <svg viewBox="0 0 100 95" aria-hidden="true">
            <g fill="#76C6FF">
              <rect x="8" y="50" width="8" height="12" rx="4" /><rect x="23" y="38" width="8" height="24" rx="4" />
              <rect x="38" y="20" width="8" height="42" rx="4" /><rect x="53" y="30" width="8" height="32" rx="4" />
              <rect x="68" y="12" width="8" height="50" rx="4" /><rect x="83" y="25" width="8" height="37" rx="4" />
            </g>
          </svg>
        </div>
        <div class="timeline">
          <div class="time-ruler"><span>模拟面试</span><span>回答复盘</span></div>
          <div class="time-track"><span>岗位要求</span><span>逐题问答</span><span>同题重练</span></div>
          <div class="time-track audio"><span>提问 → 作答 → 追问</span></div>
          <div class="time-track"><span>回答原话</span><span>待补充信息</span><span>改进建议</span></div>
        </div>
      </template>

      <!-- 训练数据治理流程图 -->
      <svg
        v-else
        class="diagram-preview"
        role="img"
        aria-label="训练数据质检示例，包含规则、样本构造、自动检查和人工抽检"
        viewBox="0 0 500 245"
      >
        <rect x="12" y="28" width="476" height="188" rx="12" fill="#162544" stroke="#5F9EFF" stroke-dasharray="5 5" />
        <g fill="#CDE1FF" font-family="sans-serif" font-size="13"><text x="29" y="52">训练样本质检</text></g>
        <g fill="none" stroke="#69AFFF" stroke-width="2"><path d="M122 124h30m102 0h30m102 0h22" /></g>
        <g fill="#223B66" stroke="#628FCC">
          <rect x="28" y="92" width="94" height="64" rx="8" /><rect x="152" y="92" width="102" height="64" rx="8" />
          <rect x="284" y="92" width="102" height="64" rx="8" /><rect x="408" y="92" width="64" height="64" rx="8" />
        </g>
        <g fill="#FFF" text-anchor="middle" font-size="13" font-family="sans-serif">
          <text x="75" y="120">原始资料</text><text x="75" y="139">标注规则</text>
          <text x="203" y="120">样本构造</text><text x="203" y="139">数据集划分</text>
          <text x="335" y="120">重复检查</text><text x="335" y="139">泄漏检查</text>
          <text x="440" y="120">人工</text><text x="440" y="139">抽检</text>
        </g>
        <g fill="#A8C3E8" font-size="12" font-family="sans-serif">
          <text x="29" y="188">候选样本可追溯来源，并附人工抽检清单</text>
        </g>
      </svg>
    </div>
  </div>
  <div class="preview-footer">
    <div class="foru-tags">
      <span v-for="tag in feature.tags.slice(0, 2)" :key="tag">{{ tag }}</span>
    </div>
    <RouterLink v-if="!detail" :to="{ name: 'detail', params: { slug: feature.slug } }">查看详情<Icon name="chev" :size="14" /></RouterLink>
  </div>
</template>

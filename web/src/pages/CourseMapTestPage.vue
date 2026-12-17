<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useCopy } from '../composables/useCopy'

const endpoint = '/api/admin/course-map-tasks'
const example = JSON.stringify({professionId:'1709',professionName:'现代纺织技术',years:3},null,2)
const groupExample = JSON.stringify({years:3,professionGroupName:'现代纺织技术',professions:[{professionId:'1709',professionName:'现代纺织技术'},{professionId:'1712',professionName:'针织技术与针织服装'},{professionId:'1713',professionName:'数字化染整技术'},{professionId:'1719',professionName:'纺织品检验与贸易'},{professionId:'1541',professionName:'高分子材料智能制造技术'},{professionId:'1714',professionName:'纺织品设计'}]},null,2)
const statusLabels = { queued: '排队中', running: '生成中', succeeded: '已完成', failed: '失败' }

type Task = { taskId: string; status: keyof typeof statusLabels; error?: string; lookup?: {dataReadAt?: string; taskExcerpts?: number; jdSamples?: number; overviewTaskId?: string; courseCount?: number; limitations?: string[]} }
const body = ref(example)
const taskId = ref('')
const task = ref<Task>()
const result = ref('')
const resultEl = ref<HTMLElement | null>(null)
const { copy } = useCopy()
const error = ref('')
const busy = ref(false)
const response = ref('')
const controller = new AbortController()
let timer: ReturnType<typeof setTimeout> | undefined

const statusLabel = computed(() => task.value ? statusLabels[task.value.status] : '尚未查询')

function clearPoll() {
  clearTimeout(timer)
  timer = undefined
}

onUnmounted(() => {
  clearPoll()
  controller.abort()
})

async function request(suffix = '', payload?: object): Promise<unknown> {
  const method = payload ? 'POST' : 'GET'
  const http = await fetch(endpoint + suffix, {
    method,
    headers: {
      'X-Plaza-Admin': '1',
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
    redirect: 'error',
    cache: 'no-store',
  })
  response.value = method + ' · HTTP ' + http.status
  const data = await http.json().catch(() => null)
  if (!http.ok) {
    if(data?.error === 'COURSE_MAP_CAPACITY_INFEASIBLE') throw Error('课程数量无法满足所选学制每学期 1～4 门的要求，请调整学制或课程体系。')
    if(data?.error === 'OVERVIEW_REQUIRED') throw Error('请先生成同一专业或专业群的课程概览，再生成课程地图。')
    const code = typeof data?.error === 'string' ? ' · ' + data.error : ''
    const hint = http.status === 401 ? '登录已失效，请刷新页面重新登录。'
      : http.status === 404 ? '请确认任务编号和当前项目的代理地址。'
      : http.status === 503 ? '后端尚未启用课程数据接口。' : ''
    throw Error('HTTP ' + http.status + code + ' ' + hint)
  }
  if (!data || typeof data !== 'object') throw Error('接口没有返回 JSON，请检查当前访问地址。')
  return data
}

function readTask(data: unknown): Task {
  const info = data as Partial<Task>
  if (typeof info.taskId !== 'string' || !info.status || !Object.prototype.hasOwnProperty.call(statusLabels, info.status)) {
    throw Error('响应缺少有效的任务编号或状态。')
  }
  return info as Task
}

async function refresh(id: string) {
  task.value = readTask(await request('/' + encodeURIComponent(id)))
  if (task.value.status === 'succeeded') {
    result.value = JSON.stringify(await request('/' + encodeURIComponent(id) + '/result'), null, 2)
  } else if (task.value.status !== 'failed' && !controller.signal.aborted) {
    timer = setTimeout(() => { void queryTask() }, 2500)
  }
}

async function run(action: () => Promise<void>) {
  if (busy.value) return
  clearPoll()
  error.value = ''
  busy.value = true
  try {
    await action()
  } catch (cause) {
    if (!controller.signal.aborted) {
      error.value = cause instanceof Error ? cause.message : '请求失败，请稍后重试。'
    }
  } finally {
    busy.value = false
  }
}

function queryTask() {
  const id = taskId.value.trim()
  if (!id) return
  return run(() => refresh(id))
}

function submit() {
  return run(async () => {
    let payload: unknown
    try {
      payload = JSON.parse(body.value)
    } catch {
      throw Error('请求内容不是有效的 JSON。')
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error('请求内容必须是 JSON 对象。')
    task.value = readTask(await request('', payload))
    taskId.value = task.value.taskId
    result.value = ''
    timer = setTimeout(() => { void queryTask() }, 2500)
  })
}

function download() {
  const url = URL.createObjectURL(new Blob([result.value], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'course-map-result.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>

<template>
  <section class="test-page" aria-labelledby="test-title">
    <header class="page-heading">
      <h1 id="test-title">课程地图数据测试</h1>
      <p>入参与课程概览相同。读取同调用方最近成功的课程概览，生成学期编排与先修关系。</p>
    </header>

    <div class="test-grid">
      <form class="panel" @submit.prevent="submit">
        <h2>提交任务</h2>
        <p class="field-hint">已使用管理员授权。数据仅供模拟展示；saved 为模拟状态，不代表已保存到 IAi，未经院校审核；请先完成同范围课程概览。</p>

        <div class="field-heading">
          <label for="iai-body">专业范围 JSON</label>
          <div><button class="plain" type="button" @click="body = example">单专业</button><button class="plain" type="button" @click="body = groupExample">专业群</button></div>
        </div>
        <textarea id="iai-body" v-model="body" spellcheck="false" rows="11" required></textarea>
        <button class="primary" type="submit" :disabled="busy">提交任务</button>
      </form>

      <section class="panel" aria-labelledby="test-result">
        <div class="panel-heading">
          <h2 id="test-result">任务与结果</h2>
          <span class="status" :data-status="task?.status" aria-live="polite">{{ statusLabel }}</span>
        </div>
        <form class="task-lookup" @submit.prevent="queryTask">
          <label for="iai-task">任务编号</label>
          <div class="field-heading">
            <input id="iai-task" v-model="taskId" placeholder="提交后自动填入" :readonly="busy" @input="clearPoll(); task = undefined; result = ''; response = ''; error = ''" />
            <button type="submit" :disabled="!taskId.trim() || busy">查询</button>
          </div>
        </form>
        <p v-if="error || task?.error" class="error" role="alert">{{ error || task?.error }}</p>
        <p v-if="task?.lookup" class="field-hint">来源课程概览：{{ task.lookup.overviewTaskId }} · {{ task.lookup.courseCount }} 门课程</p>
        <div class="field-heading">
          <span class="field-hint" aria-live="polite">{{ busy ? '正在请求…' : response }}</span>
          <div v-if="result" class="result-actions">
            <button class="plain" type="button" @click="copy(result, 'JSON 已复制', resultEl)">复制 JSON</button>
            <button class="plain" type="button" @click="download">下载 JSON</button>
          </div>
        </div>
        <pre v-if="result" ref="resultEl" tabindex="0" aria-label="任务结果 JSON">{{ result }}</pre>
        <p v-else class="empty">
          {{ task?.status === 'queued' || task?.status === 'running' ? '生成完成后，结果会自动显示在这里。' : '提交新任务，或输入已有任务编号。' }}
        </p>
      </section>
    </div>
  </section>
</template>

<style scoped>
.test-page { max-width: 1120px; margin: 0 auto; padding: 0 0 32px; color: var(--ink-strong); }
.page-heading { margin-bottom: 28px; }
h1 { margin: 0 0 8px; font-size: clamp(30px, 4vw, 43px); letter-spacing: -.035em; }
h2 { margin: 0; font-size: var(--fs-xl); letter-spacing: -.015em; }
.page-heading p, .field-hint, .empty { margin: 0; color: var(--ink-body); font-size: var(--fs-sm); }
.test-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
.panel { display: grid; min-width: 0; gap: 12px; padding: 22px; border: 1px solid var(--line-hair); border-radius: var(--r-box); background: var(--surface-card); }
.field-heading, .panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 26px; }
.result-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; }
.task-lookup { display: grid; gap: 8px; }
label { color: var(--ink-body); font-size: var(--fs-sm); font-weight: var(--fw-semibold); }
input, textarea, pre { box-sizing: border-box; width: 100%; min-width: 0; border: 1px solid var(--line-edge); background: var(--surface-sunken); color: var(--ink-strong); }
input { border-radius: var(--r-ctl); min-height: 44px; padding: 8px 14px; }
textarea, pre { padding: 14px; border-radius: 12px; font: 13px/1.65 var(--font-mono); }
textarea { resize: vertical; }
pre { max-height: 520px; margin: 0; overflow: auto; }
button { min-height: 44px; justify-self: start; white-space: nowrap; border: 1px solid var(--line-edge); border-radius: var(--r-ctl); padding: 0 15px; background: var(--surface-card); color: var(--ink-strong); cursor: pointer; font-size: var(--fs-sm); }
button:disabled { opacity: .5; cursor: default; }
button.primary { background: var(--brand); color: var(--brand-on); border-color: transparent; }
button.plain { min-height: 36px; padding: 0 8px; border-color: transparent; color: var(--sk-blue); }
:is(button, input, textarea, pre):focus-visible { outline: 2px solid var(--sk-blue); outline-offset: 2px; }
.status { border-radius: var(--r-ctl); padding: 3px 10px; color: var(--ink-body); background: var(--surface-sunken); font-size: var(--fs-xs); }
.status[data-status="running"] { color: var(--sk-blue); }
.status[data-status="succeeded"] { color: var(--ok); background: var(--ok-soft); }
.status[data-status="failed"], .error { color: var(--danger); background: var(--danger-soft); }
.error { margin: 0; border-radius: 10px; padding: 10px; overflow-wrap: anywhere; }
.empty { padding: 25px 10px; background: var(--surface-sunken); border-radius: 12px; text-align: center; }
@media (max-width: 760px) {
  .test-page { padding: 0 0 24px; }
  .test-grid { grid-template-columns: minmax(0, 1fr); }
  .panel { padding: 16px; }
}
</style>

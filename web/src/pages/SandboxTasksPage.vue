<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSession } from '../composables/session'

interface Task {
  id: string
  requestText: string
  status: string
  hasDelivery: boolean
  error: string | null
  canResume?: boolean
}
const prefix = '/api/auth/sandbox/tasks'
const labels: Record<string, string> = {
  queued: '排队中', running: '运行中', pausing: '正在保存进度', paused: '已暂停',
  cancel_requested: '正在终止', succeeded: '已完成', cancelled: '已终止', interrupted: '运行中断', failed: '执行失败',
}
const active = ['queued', 'running', 'pausing', 'cancel_requested']
const { user, loading, openLogin } = useSession()
const tasks = ref<Task[]>([])
const selected = ref('')
const current = computed(() => tasks.value.find(t => t.id === selected.value))
const input = ref('')
const message = ref('')
const submitting = ref(false)
const controlling = ref(false)
const available = ref(false)
const needsLogin = ref(false)
let retryId = ''
let retryText = ''
let reads = 0
let timer: ReturnType<typeof setTimeout>
let disposed = false
let authVersion = 0

const taskPath = (id: string) => prefix + '/' + encodeURIComponent(id)

async function request<T>(url: string, payload?: unknown): Promise<T> {
  const response = await fetch(url, {
    method: payload === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: payload === undefined ? {} : { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload), signal: AbortSignal.timeout(20000),
  })
  if (response.status === 401) {
    needsLogin.value = true
    tasks.value = []
    selected.value = ''
    throw new Error('登录已过期，请重新登录。')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error(data?.error || '任务服务暂不可用，请稍后刷新。')
  return data
}

function scheduleRefresh() {
  clearTimeout(timer)
  if (!disposed && !document.hidden && !needsLogin.value && tasks.value.some(t => active.includes(t.status))) {
    timer = setTimeout(refresh, 5000)
  }
}
async function refresh() {
  if (!user.value || needsLogin.value || disposed) return
  const generation = ++reads
  try {
    const { tasks: rows } = await request<{ tasks: Task[] }>(prefix)
    if (generation !== reads || disposed) return
    tasks.value = rows
    if (!rows.some(t => t.id === selected.value)) selected.value = rows[0]?.id ?? ''
    available.value = true
    message.value = ''
  } catch (e) {
    if (generation === reads && !disposed) message.value = e instanceof Error ? e.message : '读取任务失败。'
  } finally {
    if (generation === reads) scheduleRefresh()
  }
}
async function submit() {
  const requestText = input.value.trim()
  if (!requestText || !available.value || submitting.value) return
  const version = authVersion
  submitting.value = true
  if (!retryId || requestText !== retryText) {
    retryId = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
    retryText = requestText
  }
  try {
    const { task } = await request<{ task: Task }>(prefix, { requestId: retryId, skill: 'wechat-report', requestText })
    if (version !== authVersion || disposed) return
    selected.value = task.id
    input.value = ''
    retryId = ''
    await refresh()
  } catch (e) {
    if (version === authVersion) message.value = e instanceof Error ? e.message : '提交失败，请重试。'
  } finally { submitting.value = false }
}
async function control(task: Task, action: 'pause' | 'resume' | 'cancel') {
  if (controlling.value || (action === 'cancel' && !window.confirm('确定终止这项任务？'))) return
  const version = authVersion
  controlling.value = true
  try {
    await request(taskPath(task.id) + '/' + action, {})
    if (version === authVersion && !disposed) await refresh()
  } catch (e) {
    if (version === authVersion) message.value = e instanceof Error ? e.message : '操作失败，请刷新任务。'
  } finally { controlling.value = false }
}
watch(() => user.value?.id, () => {
  authVersion++
  reads++
  clearTimeout(timer)
  tasks.value = []
  selected.value = input.value = message.value = retryId = retryText = ''
  available.value = needsLogin.value = false
  void refresh()
}, { immediate: true })
function visibility() { if (!document.hidden) void refresh() }
onMounted(() => document.addEventListener('visibilitychange', visibility))
onBeforeUnmount(() => {
  disposed = true
  reads++
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', visibility)
})
</script>

<template>
  <section class="task-page">
    <header><h1>微信公众号报告</h1><RouterLink :to="{ name: 'experience' }">返回在线对话</RouterLink></header>
    <p v-if="loading">正在读取账号…</p>
    <button v-else-if="!user || needsLogin" class="primary" @click="openLogin">登录广场</button>
    <template v-else>
      <form @submit.prevent="submit">
        <label for="report-request">报告需求</label>
        <textarea id="report-request" v-model="input" rows="3" maxlength="12000" :disabled="submitting" placeholder="例如，分析广东省人工智能产业的人才需求，供高职院校专业负责人阅读。" />
        <button class="primary" :disabled="!available || !input.trim() || submitting">{{ submitting ? '提交中…' : '生成报告' }}</button>
      </form>
      <div class="list-title"><h2>我的任务</h2><button @click="refresh">刷新</button></div>
      <p v-if="!tasks.length && available">尚无报告任务。</p>
      <ul>
        <li v-for="task in tasks" :key="task.id">
          <button class="row" :aria-pressed="task.id === selected" @click="selected = task.id">
            <strong>{{ task.requestText }}</strong><span>{{ labels[task.status] || task.status }}</span>
          </button>
        </li>
      </ul>
      <section v-if="current" :key="current.id" class="detail" aria-label="选中任务">
        <p v-if="current.error">{{ current.error }}</p>
        <div class="actions">
          <button v-if="['queued','running'].includes(current.status)" :disabled="controlling" @click="control(current,'pause')">暂停任务</button>
          <button v-if="current.status === 'paused' || current.canResume" :disabled="controlling" @click="control(current,'resume')">续跑任务</button>
          <button v-if="['queued','running','pausing','paused'].includes(current.status) || current.canResume" :disabled="controlling" @click="control(current,'cancel')">终止任务</button>
          <template v-if="current.hasDelivery">
            <a :href="taskPath(current.id) + '/web/'" target="_blank" rel="noopener noreferrer">查看报告网页</a>
            <a :href="taskPath(current.id) + '/downloads/0'" download>下载图片 ZIP</a>
          </template>
        </div>
      </section>
    </template>
    <p v-if="message" role="alert">{{ message }}</p>
  </section>
</template>

<style scoped>
.task-page { max-width: 760px; margin: 0 auto; padding: 40px 20px 64px; color: var(--sk-ink-1) }
header, .list-title, .row, .actions { display: flex; align-items: center; justify-content: space-between; gap: 12px }
header { margin-bottom: 28px } h1 { font-size: clamp(24px,4vw,34px) } h2 { font-size: 19px }
form { display: grid; gap: 10px } label { font-weight: 600 }
textarea { resize: vertical; padding: 12px; border: 1px solid var(--sk-input-border); border-radius: 12px; font: inherit; background: var(--surface-card); color: inherit }
button, .actions a { padding: 9px 16px; border-radius: 999px; background: var(--sk-fill); font: inherit; color: var(--sk-ink-1); cursor: pointer }
button:disabled { opacity: .5; cursor: default } button.primary { justify-self: end; background: var(--sk-btn); color: white }
.list-title { margin-top: 32px } ul { margin: 10px 0; padding: 0; list-style: none }
.row { width: 100%; text-align: left; border-radius: 8px; background: transparent; padding: 12px }
.row[aria-pressed=true] { background: var(--sk-fill) } .row strong { overflow-wrap: anywhere } .row span { flex-shrink: 0; color: var(--sk-ink-2); font-size: 13px }
.actions { justify-content: flex-start; flex-wrap: wrap } header a, .actions a { color: var(--sk-blue) } .detail, [role=alert] { margin-top: 16px }
</style>

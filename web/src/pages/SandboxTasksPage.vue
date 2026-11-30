<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSession } from '../composables/session'

interface Skill { id: string; name: string; description: string }
interface Delivery { webPaths: string[]; downloadPaths: string[]; downloadNames: string[] }
interface Task {
  skill: string
  result?: { delivery: Delivery | null; turn?: { finalText: string } } | null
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
const skills = ref<Skill[]>([])
const chosenSkill = ref('wechat-report')
const detail = ref<Task | null>(null)
const publications = ref<(string | null)[]>([])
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

async function request<T>(url: string, payload?: unknown, method = payload === undefined ? 'GET' : 'POST'): Promise<T> {
  const response = await fetch(url, {
    method, credentials: 'same-origin', cache: 'no-store',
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
    const [{ tasks: rows }, catalog] = await Promise.all([
      request<{ tasks: Task[] }>(prefix),
      skills.value.length ? Promise.resolve({ skills: skills.value }) : request<{ skills: Skill[] }>('/api/auth/sandbox/skills'),
    ])
    if (generation !== reads || disposed) return
    skills.value = catalog.skills
    if (!skills.value.some(s => s.id === chosenSkill.value)) chosenSkill.value = skills.value[0]?.id || ''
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
  const retryKey = JSON.stringify([chosenSkill.value, requestText])
  if (!retryId || retryKey !== retryText) {
    retryId = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
    retryText = retryKey
  }
  try {
    const { task } = await request<{ task: Task }>(prefix, { requestId: retryId, skill: chosenSkill.value, requestText })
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
watch([selected, () => current.value?.status], async ([id, status], _, onCleanup) => {
  let stale = false
  onCleanup(() => { stale = true })
  detail.value = null
  publications.value = []
  if (!id || status !== 'succeeded') return
  try {
    const { task } = await request<{ task: Task }>(taskPath(id))
    if (stale) return
    const pages = task.result?.delivery?.webPaths || []
    const shares = await Promise.all(pages.map((_p, i) => request<{ path: string | null }>(taskPath(id) + '/publications/' + i)))
    if (!stale) { detail.value = task; publications.value = shares.map(s => s.path) }
  } catch (e) { if (!stale) message.value = e instanceof Error ? e.message : '成品读取失败。' }
})
async function sharePage(id: string, index: number) {
  if (controlling.value) return
  controlling.value = true
  try {
    const result = await request<{ path: string | null }>(taskPath(id) + '/publications/' + index, undefined, publications.value[index] ? 'DELETE' : 'POST')
    if (selected.value === id) publications.value[index] = result.path
  } catch (e) { message.value = e instanceof Error ? e.message : '分享操作失败。' }
  finally { controlling.value = false }
}
watch(() => user.value?.id, () => {
  skills.value = []
  publications.value = []
  detail.value = null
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
    <header><h1>智能体任务</h1><RouterLink :to="{ name: 'experience' }">返回在线对话</RouterLink></header>
    <p v-if="loading">正在读取账号…</p>
    <button v-else-if="!user || needsLogin" class="primary" @click="openLogin">登录广场</button>
    <template v-else>
      <form @submit.prevent="submit">
        <label for="task-skill">智能体</label>
        <select id="task-skill" v-model="chosenSkill" :disabled="submitting"><option v-for="skill in skills" :key="skill.id" :value="skill.id">{{ skill.name }}</option></select>
        <label for="report-request">任务需求</label>
        <textarea id="report-request" v-model="input" rows="3" maxlength="12000" :disabled="submitting" placeholder="输入任务要求和期望的交付物" />
        <button class="primary" :disabled="!available || !chosenSkill || !input.trim() || submitting">{{ submitting ? '提交中…' : '提交任务' }}</button>
      </form>
      <div class="list-title"><h2>我的任务</h2><button @click="refresh">刷新</button></div>
      <p v-if="!tasks.length && available">尚无任务。</p>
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
          <template v-if="detail?.result?.delivery">
            <div v-for="(path, i) in detail.result.delivery.webPaths" :key="path" class="assets">
              <a :href="path" target="_blank" rel="noopener noreferrer">查看网页{{ detail.result.delivery.webPaths.length > 1 ? ' ' + (i + 1) : '' }}</a>
              <button :disabled="controlling" @click="sharePage(current.id, i)">{{ publications[i] ? '撤回分享' : '分享网页' }}</button>
              <a v-if="publications[i]" :href="publications[i]!" target="_blank" rel="noopener noreferrer">打开分享链接</a>
            </div>
            <a v-for="(path, i) in detail.result.delivery.downloadPaths" :key="path" :href="path" download>{{ detail.result.delivery.downloadNames[i] }}</a>
          </template>
          <p v-else-if="detail?.result?.turn?.finalText">{{ detail.result.turn.finalText }}</p>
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
select { padding: 10px 12px; font: inherit; border: 1px solid var(--sk-input-border); border-radius: 12px; color: inherit; background: var(--surface-card) }
.assets { display: flex; align-items: center; gap: 8px; flex-wrap: wrap }
textarea { resize: vertical; padding: 12px; border: 1px solid var(--sk-input-border); border-radius: 12px; font: inherit; background: var(--surface-card); color: inherit }
button, .actions a { padding: 9px 16px; border-radius: 999px; background: var(--sk-fill); font: inherit; color: var(--sk-ink-1); cursor: pointer }
button:disabled { opacity: .5; cursor: default } button.primary { justify-self: end; background: var(--sk-btn); color: white }
.list-title { margin-top: 32px } ul { margin: 10px 0; padding: 0; list-style: none }
.row { width: 100%; text-align: left; border-radius: 8px; background: transparent; padding: 12px }
.row[aria-pressed=true] { background: var(--sk-fill) } .row strong { overflow-wrap: anywhere } .row span { flex-shrink: 0; color: var(--sk-ink-2); font-size: 13px }
.actions { justify-content: flex-start; flex-wrap: wrap } header a, .actions a { color: var(--sk-blue) } .detail, [role=alert] { margin-top: 16px }
</style>

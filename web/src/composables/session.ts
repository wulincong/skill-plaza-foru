import { ref } from 'vue'
import { selectAccount } from './browserHistory'
import { AUTH_COOKIE_NAMES, readAuthCookie } from '../../shared/authCookies.ts'
import { toast } from './toast.ts'

export interface SessionUser {
  id: string
  phone: string
  nickname: string
  avatar: string
}
const user = ref<SessionUser | null>(null)
const loading = ref(true)
const unavailable = ref(false)
let initialized = false
let observed: string | null = null
let navigating = false

function resetWorkspace() {
  user.value = null
  selectAccount('')
}

function changed() {
  if (navigating) return
  navigating = true
  resetWorkspace()
  loading.value = true
  location.reload()
}

function checkCookie() {
  if (!loading.value && readAuthCookie(document.cookie) !== observed) changed()
}


export function useSession() {
  async function restore() {
    if (initialized) return
    initialized = true
    window.addEventListener('plaza-account-changed', changed)
    window.addEventListener('focus', checkCookie)
    window.addEventListener('pageshow', checkCookie)
    document.addEventListener('visibilitychange', checkCookie)
    window.setInterval(checkCookie, 2000)
    try { localStorage.removeItem('skill-plaza:user'); localStorage.removeItem('skill-plaza:history-key') } catch { /* storage may be disabled */ }
    try {
      const url = new URL(location.href)
      const hashQuery = /^(#[^?#]*)\?([^#]*)(#.*)?$/.exec(url.hash)
      const hashParams = new URLSearchParams(hashQuery?.[2])
      const tickets = [...url.searchParams.getAll('st'), ...hashParams.getAll('st')]
      const code = tickets[tickets.length - 1]
      let failed = url.searchParams.has('login_error') || hashParams.has('login_error')
      if (code !== undefined || failed) {
        url.searchParams.delete('st')
        url.searchParams.delete('login_error')
        if (hashQuery && (hashParams.has('st') || hashParams.has('login_error'))) {
          hashParams.delete('st')
          hashParams.delete('login_error')
          const query = hashParams.toString()
          url.hash = hashQuery[1] + (query ? `?${query}` : '') + (hashQuery[3] || '')
        }
        history.replaceState(history.state, '', url.pathname + url.search + url.hash)
      }
      let token: string | undefined
      if (code !== undefined) {
        try {
          const response = await fetch('/api/auth/exchange', {
            method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(20_000),
            referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }),
          })
          if (!response.ok) throw new Error()
          const data = await response.json()
          if (typeof data.token !== 'string' || !data.token) throw new Error()
          token = data.token
        } catch { failed = true }
      }
      if (token) {
        const value = encodeURIComponent(token)
        for (const name of AUTH_COOKIE_NAMES) {
          document.cookie = `${name}=${value}; Path=/; SameSite=Lax; Max-Age=86400${location.protocol === 'https:' ? '; Secure' : ''}`
        }
      }
      if (failed && !token) toast('登录未成功，请重试')
      observed = readAuthCookie(document.cookie)
      const response = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(20_000) })
      if (response.status === 401) { resetWorkspace(); observed = readAuthCookie(document.cookie); return }
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (!/^usr-[a-f0-9]{32}-$/.test(data.scope) || !data.user?.id) throw new Error()
      if (readAuthCookie(document.cookie) !== observed) { changed(); return }
      selectAccount(data.scope)
      user.value = data.user
    } catch { unavailable.value = true; toast('暂时无法获取用户信息，请稍后刷新') }
    finally { loading.value = false }
  }
  async function openLogin() {
    const returnTo = location.origin + location.pathname + location.search + location.hash
    try {
      const response = await fetch('/api/auth/config', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(20_000) })
      if (!response.ok) throw new Error()
      const { appId, centerUrl } = await response.json()
      const target = new URL(`${centerUrl}/login`)
      target.searchParams.set('app_id', appId)
      target.searchParams.set('redirect_url', returnTo)
      location.assign(target.href)
    } catch { toast('登录未成功，请重试') }
  }
  async function logout() {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', signal: AbortSignal.timeout(20_000), headers: { 'X-Plaza-Auth': '1' } })
      if (!response.ok) throw new Error()
      const data = await response.json()
      navigating = true
      resetWorkspace()
      location.assign(data.url)
    } catch { toast('退出未成功，请重试') }
  }
  return { user, loading, unavailable, restore, openLogin, logout }
}

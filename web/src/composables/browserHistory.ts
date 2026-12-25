// A UI precondition only. The backend always verifies the platform token.
let account = ''
const scopeKey = 'skill-plaza:chat-account'
export function selectAccount(scope: string) {
  account = scope
  try {
    if (!scope || sessionStorage.getItem(scopeKey) !== scope) {
      sessionStorage.removeItem('skill-plaza:in-flight-chat')
      sessionStorage.removeItem('skill-plaza:pending-form-task')
    }
    if (scope) sessionStorage.setItem(scopeKey, scope)
    else sessionStorage.removeItem(scopeKey)
  } catch { /* Storage may be disabled. */ }
}

export async function accountFetch(url: string, init: RequestInit = {}) {
  const expected = account
  if (typeof window !== 'undefined' && !expected) throw new Error('请先登录。')
  const headers = new Headers(init.headers)
  if (expected) headers.set('X-Plaza-Account', expected)
  const response = await fetch(url, { ...init, headers, credentials:'same-origin', cache:'no-store' })
  if (expected !== account) throw new Error('登录状态已改变。')
  if (expected && (response.status === 401 || response.status === 412)) {
    window.dispatchEvent(new Event('plaza-account-changed'))
    throw new Error('登录状态已改变。')
  }
  return response
}

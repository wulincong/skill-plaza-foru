export const AUTH_COOKIE_NAMES = ['TOKEN', 'TOKEN_ROLE_GROUP_COLLEGE'] as const

export function readAuthCookie(header: string, names: readonly string[] = AUTH_COOKIE_NAMES): string | null {
  const cookies = header.split(';').map(part => part.trim())
  for (const name of names) {
    const prefix = `${name}=`
    for (const cookie of cookies) {
      if (!cookie.startsWith(prefix)) continue
      try {
        const value = decodeURIComponent(cookie.slice(prefix.length))
        if (value && value.length <= 3000) return value
      } catch { /* Try the next cookie. */ }
    }
  }
  return null
}

import { pathToFileURL } from 'node:url'

const endpoint = 'https://class.foru-ai.com/gateway/course/api/course/list'

// Keep only the fields displayed on the first-party course list. Never pass a
// resource URL, lecturer profile or an untrusted HTML description to the agent.
export async function courseCatalog(request = fetch) {
  const signal = AbortSignal.timeout(15000)
  const courses = [], seen = new Set()
  let total
  try {
    for (let page = 1; ; page++) {
      const response = await request(endpoint, {
        method: 'POST', redirect: 'error', signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ extRes: false, searchStr: '', pageCurrent: page, pageSize: 100,
          positionTypeIds: [], microMajorIds: [] }),
      })
      if (!response.ok) throw Error()
      const { code, data } = await response.json()
      if (code !== 200 || !Array.isArray(data?.list) || data.pageCurrent !== page ||
          !Number.isSafeInteger(data.totalCount) || data.totalCount < 0 || data.totalCount > 2000) throw Error()
      total ??= data.totalCount
      if (total !== data.totalCount || (!data.list.length && seen.size < total)) throw Error()
      for (const item of data.list) {
        const { id, courseName, courseType, courseTags, countPeriod, isFree, coursePrice } = item
        if (typeof id !== 'string' || !/^[1-9]\d{0,19}$/.test(id) || seen.has(id)) throw Error()
        seen.add(id)
        if (courseType !== 'NORMAL' || typeof courseName !== 'string' || !courseName.trim() ||
            /^(?:测试(?:测试|课|\d|$)|test\b|\d+$)|测试\d+$/i.test(courseName.trim()) || !Number.isSafeInteger(countPeriod) || countPeriod < 1) continue
        courses.push({ id, name: courseName.trim(), periods: countPeriod,
          tags: typeof courseTags === 'string' ? courseTags.slice(0, 180) : '',
          access: isFree === 1 ? '免费' : coursePrice === 99999 ? '待开放' : '需确认权限' })
      }
      // totalPage is 0 even on populated pages. Stop only at the verified count.
      if (seen.size > total) throw Error()
      if (seen.size === total) return { status: 'ok', courses }
    }
  } catch {
    return { status: 'unavailable', courses: [] }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const catalog = await courseCatalog()
  console.log(JSON.stringify(catalog))
  if (catalog.status !== 'ok') process.exitCode = 1
}

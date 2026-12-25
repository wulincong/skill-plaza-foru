// Opt-in live test. Use an installed Playwright and Chrome, main Vite assets, and the loopback TEST backend only.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const test = 'http://127.0.0.1:8792'
const pageUrl = 'http://127.0.0.1:4188/#/experience'
async function main() {
  const browser = await chromium.launch({ executablePath:process.env.CHROME || '/opt/google/chrome/chrome' })
  const context = await browser.newContext()
  if (process.env.PLAZA_CHECK_TOKEN) await context.addCookies([{name:'TOKEN',value:encodeURIComponent(process.env.PLAZA_CHECK_TOKEN),url:test}])
  const errors = []
  context.on('page', page => page.on('pageerror', e => errors.push(e.message)))
  const token = randomUUID().slice(0,8)
  const submissions = []
  let interrupts = 0
  let offline = false
  await context.route('http://127.0.0.1:4188/api/**', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (offline) return route.abort('internetdisconnected')
    if (url.pathname === '/api/chat') submissions.push(req.postDataJSON())
    if (url.pathname.includes('/interrupt/')) interrupts++
    try {
      const res = await route.fetch({url:test + url.pathname + url.search,headers:{...req.headers(),origin:test}})
      await route.fulfill({response:res})
    } catch { await route.abort().catch(()=>{}) }
  })
  async function visit() {
    const p = await context.newPage()
    p.setDefaultTimeout(45000)
    const first = p.waitForResponse(r=>r.url().includes('/api/conversations/active'))
    await p.goto(pageUrl)
    await p.locator('.exp-textarea').waitFor()
    await first
    return p
  }
  try {
    let p = await visit()
    const task = key => p.locator('.exp-hist-item').filter({hasText:token+key})
    const post = async (key, seconds) => {
      await p.locator('.exp-textarea').fill(token+key+' 请用 bash 执行 sleep '+seconds+'，结束后仅回复“已处理'+key+'”。')
      await p.locator('.exp-send').click()
      await p.locator('.exp-stop').waitFor()
      await task(key).locator('.is-running').waitFor()
    }
    await post('A', 15)
    await p.locator('.exp-new').click()
    await post('B', 30)
    await task('A').click()
    await p.locator('.exp-msg-user').filter({hasText:token+'A'}).waitFor()
    await p.reload()
    await p.locator('.exp-msg-user').filter({hasText:token+'A'}).waitFor()
    await p.locator('.exp-stop').waitFor()
    console.log('切换与刷新后仍有两项任务')
    assert.equal(await p.locator('.exp-hist-item .is-running').count(),2)
    assert.equal(interrupts,0)
    offline = true
    await p.locator('.exp-run-status').filter({hasText:'重新连接中'}).waitFor()
    offline = false
    await p.evaluate(() => window.dispatchEvent(new Event('online')))
    await p.locator('.exp-run-status').filter({hasText:'运行中'}).waitFor()
    assert.equal(interrupts,0)
    console.log('短时断网后重连成功')
    await task('B').click()
    await p.locator('.exp-msg-user').filter({hasText:token+'B'}).waitFor()
    await p.locator('.exp-stop').click()
    await task('B').locator('.is-aborted').waitFor()
    assert.equal(interrupts,1)
    console.log('手动停止 B，A 继续执行')
    await p.close()
    p = await visit()
    await task('A').locator('.is-success').waitFor()
    await task('A').click()
    await p.locator('.exp-msg-ai').filter({hasText:'已处理A'}).waitFor()
    assert.equal(await p.locator('.exp-msg-user').count(),1)
    await p.reload()
    await p.locator('.exp-msg-ai').filter({hasText:'已处理A'}).waitFor()
    assert.equal(submissions.length,2)
    assert.equal(interrupts,1)
    assert.deepEqual(errors,[])
    console.log('关页后完成，重开后回答正确。两次提交、一次显式停止、无页面异常')
  } catch (e) {
    const p = context.pages()[0]
    if (p) console.log('页面状态',await p.locator('.exp-stream').innerText({timeout:1000}).catch(()=>''), errors)
    throw e
  } finally { await browser.close() }
}
main().catch(e=>{console.error(e);process.exitCode=1})

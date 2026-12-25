// Opt-in real-model test. Only static assets come from Vite. API traffic, including
// streaming fetch, goes directly to the local test backend without Playwright buffering.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const test = 'http://127.0.0.1:8792'
const pageUrl = test + '/#/experience'
async function main() {
  const browser = await chromium.launch({ executablePath:process.env.CHROME || '/opt/google/chrome/chrome' })
  const context = await browser.newContext()
  if (process.env.PLAZA_CHECK_TOKEN) await context.addCookies([{name:'TOKEN',value:encodeURIComponent(process.env.PLAZA_CHECK_TOKEN),url:test}])
  const errors = []
  const token = randomUUID().slice(0,8)
  let submits = 0, watches = 0, stops = 0
  await context.route(test+'/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/chat') submits++
      if (url.pathname.includes('/execution/')) watches++
      if (url.pathname.includes('/interrupt/')) stops++
      return route.continue()
    }
    const response = await route.fetch({url:'http://127.0.0.1:4188'+url.pathname+url.search})
    await route.fulfill({response})
  })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(40000)
  const head = page.locator('.tool-group-head').last()
  async function expand() {
    await head.waitFor()
    if (await head.getAttribute('aria-expanded') !== 'true') await head.click()
  }
  try {
    await page.goto(pageUrl)
    await page.locator('.exp-textarea').fill(token+' 请先用一句中文公开说明“核对两个等待任务”，再同时调用两次 bash，分别执行 sleep 8 和 sleep 16，用途分别填写“验证第一项等待”和“验证第二项等待”。最后只回复“验证完成”。')
    await page.locator('.exp-send').click()
    await page.locator('.tool-group-status').filter({hasText:'工具调用 0/2'}).waitFor()
    await expand()
    await page.locator('.tool-row-purpose').filter({hasText:'验证第二项等待'}).waitFor()
    assert.equal(await page.locator('.tool-row-status.is-running').count(),2)
    await page.locator('.tool-process-note').filter({hasText:'核对两个等待任务'}).waitFor()
    console.log('双工具起始状态、用途和公开说明通过')
    await page.locator('.exp-new').click()
    await page.locator('.exp-hist-item').filter({hasText:token}).click()
    await page.locator('.tool-group-status').filter({hasText:/工具调用 [01]\/2/}).waitFor()
    await page.reload()
    await page.locator('.tool-group-status').filter({hasText:/工具调用 [01]\/2/}).waitFor()
    await expand()
    await page.locator('.tool-group-status').filter({hasText:'工具调用 1/2'}).waitFor()
    assert.equal(await page.locator('.tool-row-line').count(),2)
    console.log('切换、刷新、并行完成进度通过')
    if (process.env.EXECUTION_SCREEN) await page.locator('.tool-group').last().screenshot({path:process.env.EXECUTION_SCREEN+'-live.png'})
    await page.locator('.exp-msg-ai').filter({hasText:'验证完成'}).waitFor()
    await page.reload()
    await page.locator('.tool-group-status').filter({hasText:'工具调用 2/2'}).waitFor()
    await expand()
    await page.setViewportSize({width:390,height:844})
    const group = page.locator('.tool-group').last()
    assert.equal(await group.locator('.tool-row-line').count(),2)
    assert.equal(await group.locator('.tool-row-status').filter({hasText:'已完成'}).count(),2)
    assert.match(await group.innerText(),/工具执行/)
    assert.doesNotMatch(await group.innerText(),/sleep|\/work|call_/)
    assert.equal(await group.evaluate(el=>el.scrollWidth <= el.clientWidth+1),true)
    if (process.env.EXECUTION_SCREEN) await group.screenshot({path:process.env.EXECUTION_SCREEN+'-saved.png'})
    assert.equal(submits,1)
    assert.ok(watches>=3)
    assert.equal(stops,0)
    assert.deepEqual(errors,[])
    console.log('历史、耗时、390px 窄屏及单次提交通过', {submits,watches,stops})
  } catch (error) {
    console.error(errors,await page.locator('.exp-stream').innerText({timeout:1000}).catch(()=>''),{submits,watches,stops})
    throw error
  } finally { await browser.close() }
}
main().catch(e=>{console.error(e);process.exitCode=1})

// Real browser and model, restricted to the isolated chat service.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const base = 'http://127.0.0.1:8792'
async function main() {
  const browser = await chromium.launch({executablePath:process.env.CHROME || '/opt/google/chrome/chrome'})
  const page = await browser.newPage()
  if (process.env.PLAZA_CHECK_TOKEN) await page.context().addCookies([{name:'TOKEN',value:encodeURIComponent(process.env.PLAZA_CHECK_TOKEN),url:base}])
  const errors = [], submits = []
  page.setDefaultTimeout(30000)
  page.on('pageerror', e => errors.push(e.message))
  await page.route(base+'/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/chat') submits.push(route.request().postDataJSON())
      return route.continue()
    }
    const response = await route.fetch({url:'http://127.0.0.1:4188'+url.pathname+url.search})
    await route.fulfill({response})
  })
  const chips = page.locator('.exp-compose .exp-skill-chip')
  const area = page.locator('.exp-textarea')
  const pick = name => page.locator('.exp-skill-item').filter({hasText:name}).click()
  const check = async () => {
    await chips.nth(1).waitFor()
    assert.equal(await chips.count(),2)
    assert.match(await chips.first().innerText(),/简历诊断与优化/)
    assert.match(await chips.last().innerText(),/AI模拟面试/)
  }
  try {
    await page.goto(base+'/#/experience')
    await page.locator('.exp-skill-trigger').click()
    await pick('AI模拟面试')
    await pick('简历诊断与优化')
    assert.equal(await page.locator('.exp-skill-item[aria-selected=true]').count(),2)
    await page.locator('.exp-skill-done').click()
    await chips.last().locator('.exp-skill-label').click()
    await check()
    await area.press('Backspace')
    assert.equal(await chips.count(),1)
    await area.fill('$ai-interview')
    await area.press('Enter')
    await check()
    assert.equal(await area.inputValue(),'')
    await area.fill('应聘测试实习生。只把“负责支付测试”改写成一句简历，再基于这段经历向我提一个面试问题，等我回答。我实际复现了双击支付的两个请求，提交了 5 份工单，未参与修复。')
    if (process.env.SKILL_SCREEN) await page.waitForTimeout(2800)
    for (const width of [1280,390]) {
      await page.setViewportSize({width,height:840})
      assert.ok(await page.locator('.exp-compose').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      if (process.env.SKILL_SCREEN) await page.locator('.exp-input-box').screenshot({path:process.env.SKILL_SCREEN+width+'.png'})
    }
    await page.locator('.exp-send').click()
    await page.locator('.exp-stop').waitFor()
    await page.reload()
    await check()
    await page.locator('.exp-msg-ai .exp-ai-note').waitFor({timeout:115000})
    const text = await page.locator('.exp-msg-ai').last().innerText()
    assert.match(text,/5\s*份|五份/)
    assert.match(text,/[?？]/)
    await page.reload()
    await check()
    await page.locator('.exp-assistants').filter({hasText:'AI模拟面试'}).waitFor()
    assert.equal(submits.length,1)
    assert.deepEqual(submits[0].skills,['resume-police','ai-interview'])
    assert.equal(submits[0].skill,'resume-police')
    await chips.first().locator('.exp-skill-x').click()
    assert.equal(await chips.count(),1)
    assert.match(await chips.first().innerText(),/AI模拟面试/)
    assert.deepEqual(errors,[])
    console.log('双选、设为主、键盘增删、窄屏、原任务两次刷新、历史标记和一次提交通过')
  } catch(e) {
    console.error(errors, submits.map(r=>r.skills), (await page.locator('.exp-msg-ai').last().innerText({timeout:500}).catch(()=>'' )).slice(-350))
    throw e
  } finally { await browser.close() }
}
main().catch(e=>{console.error(e);process.exitCode=1})

// Opt-in real Chrome + model test on the isolated test queue. The synthetic
// PDF contains numbers deliberately absent from the first assistant reply.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const base = 'http://127.0.0.1:8792'
async function main() {
  const { processDocument } = await import('../../sandbox-v2/src/documents.ts')
  const { pdf } = await processDocument('latex', Buffer.from(String.raw`\documentclass[UTF8]{ctexart}
\begin{document}
软件测试实习生 简历。校园商城项目中，我负责复现支付故障，编写了 37 条测试用例，提交 9 份缺陷工单。没有参与代码修复。
\end{document}`))
  const browser = await chromium.launch({executablePath:process.env.CHROME || '/opt/google/chrome/chrome'})
  const page = await browser.newPage()
  if (process.env.PLAZA_CHECK_TOKEN) await page.context().addCookies([{name:'TOKEN',value:encodeURIComponent(process.env.PLAZA_CHECK_TOKEN),url:base}])
  const errors = [], requests = []
  const marker = 'S' + randomUUID().slice(0,8)
  page.setDefaultTimeout(90000)
  page.on('pageerror', e => errors.push(e.message))
  await page.route(base+'/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/chat') requests.push(route.request().postDataJSON())
      return route.continue()
    }
    const response = await route.fetch({url:'http://127.0.0.1:4188'+url.pathname+url.search})
    await route.fulfill({response})
  })
  const names = page.locator('.exp-ai-name')
  const switchToResume = async () => {
    await page.locator('.exp-skill-trigger').click()
    await page.locator('.exp-skill-item').filter({hasText:'resume-police'}).click()
  }
  async function send(text, index) {
    await page.locator('.exp-textarea').fill(text)
    await page.locator('.exp-send').click()
    await page.locator('.exp-msg-ai').nth(index).locator('.exp-ai-note').waitFor()
    assert.equal(await page.locator('.exp-msg-user').count(), index+1)
    return page.locator('.exp-msg-ai').nth(index).innerText()
  }
  try {
    await page.goto(base+'/#/experience')
    await page.locator('.exp-attach-input').setInputFiles({name:'测试简历.pdf',mimeType:'application/pdf',buffer:Buffer.from(pdf,'base64')})
    await page.locator('.exp-attach-chip:not(.is-busy)').waitFor()
    await switchToResume()
    await page.locator('.exp-skill-x').click()
    assert.equal(await page.locator('.exp-attach-chip').count(),1)
    const a = await send(marker+' 提取这份简历的岗位名称，只答岗位名，不要给出其他内容。', 0)
    assert.match(a,/软件测试/)
    await switchToResume()
    const b = await send('本轮校验代号是紫竹。诊断这份简历，只给一句改写，包含测试用例数和工单数，保留原来的阿拉伯数字。',1)
    assert.match(b,/37/)
    assert.match(b,/9/)
    console.log('通用提取后，简历智能体读到原件中的两处数字')
    await page.reload()
    await names.nth(1).waitFor()
    assert.deepEqual(await names.allTextContents(),['通用智能体','简历诊断与优化'])
    await page.locator('.exp-skill-x').click()
    const c = await send('只回答第一轮消息开头的英文数字代号和第二轮的中文校验代号。',2)
    assert.ok(c.toLowerCase().includes(marker.toLowerCase()) && c.includes('紫竹'))
    await page.reload()
    await names.nth(2).waitFor()
    assert.deepEqual(await names.allTextContents(),['通用智能体','简历诊断与优化','通用智能体'])
    const group = page.locator('.exp-hist-item').filter({hasText:marker})
    await group.first().waitFor()
    assert.equal(await group.count(),1)
    assert.deepEqual(requests.map(r=>r.skill),['general','resume-police','general'])
    assert.deepEqual(requests.map(r=>r.attachments?.length??0),[1,0,0])
    assert.equal(new Set(requests.map(r=>r.sessionId)).size,1)
    await page.locator('.exp-new').click()
    assert.equal(await names.count(),0)
    await group.click()
    await names.nth(2).waitFor()
    assert.equal(await names.count(),3)
    assert.deepEqual(errors,[])
    console.log('同一会话三次提交、两次刷新、切回通用读取两轮代号、历史恢复和逐轮智能体标签通过')
  } catch (err) {
    console.error('requests',requests.map(r=>r.skill),'titles',await names.allTextContents(),errors)
    console.error((await page.locator('.exp-msg-ai').last().innerText({timeout:800}).catch(()=>'' )).slice(-280))
    throw err
  } finally { await browser.close() }
}
main().catch(e=>{console.error(e);process.exitCode=1})

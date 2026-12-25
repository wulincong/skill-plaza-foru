// Opt-in. Supply two isolated platform logins via environment. Only talks to the test queue.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const base = 'http://127.0.0.1:8792'
const tokenA = process.env.PLAZA_CHECK_TOKEN
const tokenB = process.env.PLAZA_CHECK_TOKEN_B
const cookies = value => [{ name:'TOKEN', value:encodeURIComponent(value), url:base }]
async function main() {
  assert(tokenA && tokenB, '需要两个独立测试账号')
  const browser = await chromium.launch({executablePath:process.env.CHROME || '/opt/google/chrome/chrome'})
  const errors = []
  async function visit(token) {
    const page = await browser.newPage()
    page.setDefaultTimeout(35000)
    page.on('pageerror', e => errors.push(e.message))
    if (token) await page.context().addCookies(cookies(token))
    await page.route(base+'/**', async route => {
      const url = new URL(route.request().url())
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/p/')) return route.continue()
      const response = await route.fetch({url:'http://127.0.0.1:4188'+url.pathname+url.search})
      await route.fulfill({response})
    })
    await page.goto(base+'/#/experience')
    return page
  }
  try {
    const anon = await visit()
    await anon.locator('.account-entry button').waitFor()
    assert.equal(await anon.locator('.exp-textarea').count(),0)
    const a = await visit(tokenA), b = await visit(tokenB)
    const marker = 'isolation-' + randomUUID().slice(0,8)
    const item = page => page.locator('.exp-hist-item').filter({hasText:marker})
    const api = (p,path,method='GET') => p.request.fetch(base+path,{method})
    await a.locator('.exp-textarea').fill(marker+' 请使用 bash 执行 sleep 12，结束后只回复“本次核对成功”。')
    await a.locator('.exp-send').click()
    await item(a).locator('.is-running').waitFor()
    const {active} = await (await api(a,'/api/conversations/active')).json()
    const job = active.find(t=>t.text.includes(marker))
    assert(job)
    assert(!(await (await api(b,'/api/conversations/active')).json()).active.some(t=>t.text.includes(marker)))
    for (const action of ['status','execution','interrupt']) {
      const path = '/api/conversations/session/'+job.sessionId+'/'+action+'/'+job.requestId
      assert.equal((await api(b,path,action==='interrupt'?'POST':'GET')).status(),404)
    }
    const other = await visit(process.env.PLAZA_CHECK_TOKEN_A2 || tokenA)
    await item(other).click()
    await other.locator('.exp-msg-user').filter({hasText:marker}).waitFor()
    await a.context().addCookies(cookies(tokenB))
    await a.evaluate(()=>window.dispatchEvent(new Event('focus'))).catch(()=>{})
    await a.waitForFunction(()=>!document.body.innerText.includes('isolation-')&&!!document.querySelector('.exp-textarea'))
    assert.equal(await a.evaluate(()=>sessionStorage.getItem('skill-plaza:in-flight-chat')),null)
    await other.locator('.exp-msg-ai').filter({hasText:'本次核对成功'}).waitFor({timeout:120000})
    await other.reload()
    await item(other).waitFor()
    const run=(await (await api(other,'/api/conversations')).json()).runs.find(r=>r.clientSessionId===job.sessionId)
    assert(run)
    assert.equal((await api(b,'/api/conversations/'+run.runId)).status(),404)
    assert.equal((await api(other,'/api/conversations/'+run.runId)).status(),200)
    assert.equal(await item(b).count(),0)
    await other.context().clearCookies()
    await other.locator('.account-entry button').waitFor()
    assert.equal(await item(other).count(),0)
    assert.deepEqual(errors,[])
    console.log('通过 · 匿名登录页、双账号在途隔离、同账号跨浏览器恢复、切号清场、历史详情和退出')
  } finally { await browser.close() }
}
main().catch(e=>{console.error(e);process.exitCode=1})

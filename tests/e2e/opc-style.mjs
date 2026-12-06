import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } })
const wait = ms => page.waitForTimeout(ms)
await page.goto('http://127.0.0.1:4173/')
await page.waitForSelector('.welcome-screen', { timeout: 20000 })
await page.keyboard.press('Control+n'); await page.waitForSelector('.ProseMirror'); await wait(700)
await page.locator('.ProseMirror').click(); await page.keyboard.type('# 排版测试\n正文内容测试')
await wait(600)
await page.locator('button[aria-label="模式"]').click(); await wait(200)
await page.locator('.toolbar-submenu-item', { hasText: '排版模式' }).first().click(); await wait(1500)
const info = await page.evaluate(() => {
  const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), text: (e.textContent||'').slice(0,30) } }
  return {
    panel: q('.style-main-panel'),
    maincol: q('.style-main-col'),
    readacks: q('.style-read-acks'),
    readbody: q('.read-mode-body'),
    cards: document.querySelectorAll('.style-card').length,
    wechat: document.querySelectorAll('.device-preview-bar .sidebar-wechat-btn').length,
    h1: document.querySelectorAll('.style-read-acks h1').length,
  }
})
console.log(JSON.stringify(info, null, 2))
await browser.close()

import { chromium } from 'playwright-core'
const results = []
const ok = (n, p, e='') => { results.push(p); console.log(p ? 'ok  ' : 'FAIL', n, e) }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true })
const page = await ctx.newPage()
const wait = ms => page.waitForTimeout(ms)
const base = 'http://localhost:4173/'

await page.goto(base)
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
await page.reload(); await page.waitForSelector('.welcome-screen', { timeout: 15000 })
await page.keyboard.press('Control+n'); await page.waitForSelector('.ProseMirror', { timeout: 15000 }); await wait(800)
await page.locator('.ProseMirror').click(); await page.keyboard.type('检查内容')
await wait(600)

// 1. 已保存密钥默认空
await page.keyboard.press('Control+,'); await wait(500)
await page.locator('.settings-nav-row', { hasText: '模型管理' }).click(); await wait(500)
ok('已保存密钥列表初始为空', await page.locator('.saved-key-item').count() === 0 && await page.locator('.saved-keys').count() === 0)
await page.locator('.ui-modal-close').click(); await wait(400)

// 2. 工具栏标题关闭：尺寸不变、图标居中、标签隐藏
const before = await page.evaluate(() => { const r = document.querySelector('.toolbar-btn').getBoundingClientRect(); return [r.width, r.height] })
await page.keyboard.press('Control+,'); await wait(500)
await page.locator('.settings-nav-row', { hasText: '个性设置' }).click(); await wait(250)
await page.locator('.settings-subtab', { hasText: '排版设置' }).click(); await wait(300)
await page.locator('.ud-setting-row', { hasText: '显示工具栏按钮标题' }).first().locator('.ui-switch').click(); await wait(300)
await page.locator('.ui-modal-close').click(); await wait(600)
const after = await page.evaluate(() => {
  const btn = document.querySelector('.toolbar-btn'); const icon = btn.querySelector('.toolbar-icon'); const label = btn.querySelector('.toolbar-label')
  const b = btn.getBoundingClientRect(); const i = icon.getBoundingClientRect()
  return { size: [b.width, b.height], iconCenter: i.top + i.height / 2, btnCenter: b.top + b.height / 2, label: getComputedStyle(label).display }
})
ok('关闭标题后按钮尺寸不变', JSON.stringify(before) === JSON.stringify(after.size), `${JSON.stringify(before)} -> ${JSON.stringify(after.size)}`)
ok('关闭标题后图标居中', Math.abs(after.iconCenter - after.btnCenter) < 1.5, JSON.stringify(after))
ok('关闭标题后标签隐藏', after.label === 'none')

// 3. 关于页无 about-links
await page.keyboard.press('Control+,'); await wait(500)
await page.locator('.settings-nav-row', { hasText: '关于' }).click(); await wait(500)
ok('关于页无 about-links', await page.locator('.about-links, .about-link-btn').count() === 0)
await page.locator('.ui-modal-close').click(); await wait(400)

// 4. 页脚品牌返回欢迎页
await page.locator('.app-footer-brand').click(); await wait(700)
ok('页脚品牌返回欢迎页', await page.locator('.welcome-screen').count() === 1)

console.log(`\n=== ${results.filter(Boolean).length}/${results.length} passed ===`)
await browser.close()
process.exit(results.every(Boolean) ? 0 : 1)

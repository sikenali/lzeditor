import { chromium } from 'playwright-core'
const results = []
const ok = (n, p, e='') => { results.push(p); console.log(p?'ok  ':'FAIL', n, e) }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
const page = await context.newPage()
const wait = ms => page.waitForTimeout(ms)
const base = 'http://localhost:4173/'

await page.goto(base); await page.waitForSelector('.welcome-screen', { timeout: 15000 })
await page.keyboard.press('Control+n'); await page.waitForSelector('.ProseMirror', { timeout: 15000 }); await wait(800)
await page.locator('.ProseMirror').click(); await page.keyboard.type('最后编辑的文档')
await wait(800)

// 1. reopenLastDoc 默认 true：新会话应自动打开最后文档（无欢迎页）
const p2 = await context.newPage()
await p2.goto(base); await p2.waitForTimeout(1500)
ok('自动打开最后文档生效', await p2.locator('.welcome-screen').count() === 0 && await p2.locator('.ProseMirror').count() >= 1,
  `welcome=${await p2.locator('.welcome-screen').count()} pm=${await p2.locator('.ProseMirror').count()}`)
await p2.close()

// 关闭自动打开：新会话应显示欢迎页
await page.keyboard.press('Control+,'); await wait(500)
await page.locator('.settings-nav-row', { hasText: '个性设置' }).click(); await wait(250)
await page.locator('.settings-subtab', { hasText: '应用行为' }).click(); await wait(250)
const row = page.locator('.ud-setting-row', { hasText: '下次启动时自动打开最后编辑的文档' }).first()
if ((await row.locator('.ui-switch').getAttribute('aria-checked')) === 'true') await row.locator('.ui-switch').click()
await wait(300); await page.locator('.ui-modal-close').click(); await wait(400)
const p3 = await context.newPage()
await p3.goto(base); await p3.waitForTimeout(1500)
ok('关闭后不自动打开最后文档', await p3.locator('.welcome-screen').count() === 1, `welcome=${await p3.locator('.welcome-screen').count()}`)
await p3.close()
// 恢复 true
await page.keyboard.press('Control+,'); await wait(500)
await page.locator('.settings-nav-row', { hasText: '个性设置' }).click(); await wait(250)
await page.locator('.settings-subtab', { hasText: '应用行为' }).click(); await wait(250)
await page.locator('.ud-setting-row', { hasText: '下次启动时自动打开最后编辑的文档' }).first().locator('.ui-switch').click()
await wait(300); await page.locator('.ui-modal-close').click(); await wait(400)

// 2. 弹框图标底色跟随强调色
await page.keyboard.press('Control+,'); await wait(500)
await page.locator('.settings-nav-row', { hasText: '主题设置' }).click(); await wait(300)
const beforeIcon = await page.evaluate(() => getComputedStyle(document.querySelector('.ui-modal-icon')).backgroundColor)
await page.locator('.accent-item').nth(4).click(); await wait(500) // 霓虹珊瑚
const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent-primary').trim())
const afterIcon = await page.evaluate(() => getComputedStyle(document.querySelector('.ui-modal-icon')).backgroundColor)
ok('弹框图标底色随强调色变化', beforeIcon !== afterIcon && accent.length > 0, `${beforeIcon} -> ${afterIcon}, accent=${accent}`)
await page.locator('.ui-modal-close').click(); await wait(400)

// 3. 导出页面设置下拉不被截断
await page.locator('button[aria-label="导出"]').click(); await wait(600)
const selects = page.locator('.ui-modal .ui-select')
await selects.nth(0).locator('.ui-select-trigger').click(); await wait(300)
const menuVisible = await page.locator('.ui-select-menu').isVisible().catch(() => false)
const menuInBody = await page.evaluate(() => !!document.body.querySelector(':scope > .ui-select-menu'))
ok('纸张下拉菜单可见且不被裁切', menuVisible && menuInBody, `visible=${menuVisible} portal=${menuInBody}`)
await page.locator('.ui-select-menu .ui-select-item', { hasText: 'A3' }).first().click(); await wait(300)
const paperText = await selects.nth(0).innerText()
ok('纸张选项可选择', paperText.includes('A3'), paperText.replace(/\n/g, ' '))
await selects.nth(1).locator('.ui-select-trigger').click(); await wait(300)
await page.locator('.ui-select-menu .ui-select-item', { hasText: '横向' }).first().click(); await wait(300)
const orientText = await selects.nth(1).innerText()
ok('方向选项可选择', orientText.includes('横向'), orientText.replace(/\n/g, ' '))
await page.keyboard.press('Escape'); await wait(400)

// 4. 排版模式导航默认可见（cardVisible 默认 true）、点「隐藏」后消失、位于工具栏之前
await page.locator('button[aria-label="模式"]').click(); await wait(200)
await page.locator('.toolbar-submenu-item', { hasText: '排版模式' }).click(); await wait(1000)
ok('导航默认可见', await page.locator('.main-nav-float').count() === 1)
const order = await page.evaluate(() => {
  const inner = document.querySelector('.style-panel-inner')
  const nav = inner.querySelector('.main-nav-float'); const tb = inner.querySelector('.style-toolbar')
  return { navFirst: !!nav && !!tb && nav.compareDocumentPosition(tb) & Node.DOCUMENT_POSITION_FOLLOWING, centered: (() => {
    const p = inner.getBoundingClientRect(); const n = nav.getBoundingClientRect()
    return Math.abs((n.left + n.width/2) - (p.left + p.width/2)) < 2
  })() }
})
ok('导航与工具栏位置互换', order.navFirst)
ok('导航按钮居中', order.centered)
await page.locator('.style-action-btn', { hasText: '隐藏' }).click(); await wait(500)
ok('点隐藏后导航消失', await page.locator('.main-nav-float').count() === 0)

// 5. 导入标签文案精简
await page.locator('.style-action-btn', { hasText: '关闭' }).click(); await wait(700)
await page.locator('button[aria-label="文档库"]').click(); await wait(500)
await page.locator('.library-add-folder-btn').click(); await wait(600)
await page.locator('.ud-chip', { hasText: '在线导入' }).click(); await wait(300)
const urlText = await page.locator('.settings-content, .ud-right-content').first().innerText().catch(() => page.locator('.ud-right-content').innerText())
ok('在线导入不再显示右下角提示', !urlText.includes('点击右下角'))
await page.locator('.ud-chip', { hasText: '本地导入' }).click(); await wait(300)
const localText = await page.locator('.ud-right-content').innerText()
ok('本地导入去掉支持多选/提示', !localText.includes('支持多选') && !localText.includes('点击右下角'), localText.replace(/\n/g, ' '))
await page.locator('.ui-modal-footer .ud-btn--ghost', { hasText: '关闭' }).click(); await wait(400)

// 6. 模型管理隐私文案移除
await page.keyboard.press('Control+,'); await wait(500)
await page.locator('.settings-nav-row', { hasText: '模型管理' }).click(); await wait(500)
const modelText = await page.locator('.settings-content').innerText()
ok('模型管理隐私文案已移除', !modelText.includes('密钥只保存在本机浏览器'))
await page.locator('.ui-modal-close').click()

console.log(`\n=== ${results.filter(Boolean).length}/${results.length} passed ===`)
await browser.close()
process.exit(results.every(Boolean) ? 0 : 1)

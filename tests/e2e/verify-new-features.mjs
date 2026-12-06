import { chromium } from 'playwright-core'
const results = []
const ok = (n, p, e='') => { results.push(p); console.log(p ? 'ok  ' : 'FAIL', n, e) }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true })
const page = await ctx.newPage()
const wait = ms => page.waitForTimeout(ms)
await page.goto('http://localhost:4173/')
await page.waitForSelector('.welcome-screen', { timeout: 15000 })
await page.keyboard.press('Control+n'); await page.waitForSelector('.ProseMirror', { timeout: 15000 }); await wait(800)
await page.locator('.ProseMirror').click(); await page.keyboard.type('备份内容一')
await wait(600)

// 1. 双击标签重命名
const tab = page.locator('.meta-tab').last()
await tab.locator('.meta-tab-title').dblclick(); await wait(300)
const input = tab.locator('.meta-tab-rename-input')
ok('双击标签出现重命名输入', await input.count() === 1)
await input.fill('重命名后的文档')
await input.press('Enter'); await wait(400)
ok('重命名生效', (await tab.innerText()).includes('重命名后的文档'))

// 2. 关闭标签：有未保存内容时弹【关闭文档之前需要保存】，保存并关闭后收起（关闭=仅隐藏，文档不删）
await tab.hover(); await wait(150)
await tab.locator('.meta-tab-close').click(); await wait(400)
ok('关闭未保存标签弹保存提示', await page.locator('.ui-modal', { hasText: '关闭文档之前需要保存' }).count() === 1)
await page.locator('.ui-modal').locator('button', { hasText: '保存并关闭' }).click(); await wait(700)
ok('标签已收起', await page.locator('.meta-tab', { hasText: '重命名后的文档' }).count() === 0)

// 3. 关闭后的文档仍在文档库，可从库重开
await page.locator('.toolbar-btn[aria-label="文档库"]').click(); await wait(400)
await page.locator('.library-tree-item.doc-item', { hasText: '重命名后的文档' }).first().click(); await wait(500)
ok('从库重开标签', await page.locator('.meta-tab', { hasText: '重命名后的文档' }).count() === 1)

// 4. 新建菜单含打开文件
await page.locator('.toolbar-menu-btn', { has: page.locator('.ri-file-add-line') }).click({ force: true }); await wait(400)
console.log('DEBUG menu items', await page.locator('.toolbar-submenu-item').allInnerTexts())
ok('新建菜单有打开文件', await page.locator('.toolbar-submenu-item', { hasText: '打开文件…' }).count() === 1)
await page.keyboard.press('Escape'); await wait(300)

// 7. 关于页帮助/隐私
await page.keyboard.press('Control+,'); await wait(500)
await page.locator('.settings-nav-row', { hasText: '关于' }).click(); await wait(500)
ok('关于页 about-links 已移除', await page.locator('.about-link-btn, .about-links').count() === 0)

console.log(`\n=== ${results.filter(Boolean).length}/${results.length} passed ===`)
await browser.close()
process.exit(results.every(Boolean) ? 0 : 1)

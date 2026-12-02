import { chromium } from 'playwright-core'
const results = []
const ok = (n, p, e = '') => { results.push(p); console.log(p ? 'ok  ' : 'FAIL', n, e) }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true })
const page = await ctx.newPage()
const wait = ms => page.waitForTimeout(ms)
await page.goto('http://127.0.0.1:4173/')
await page.waitForSelector('.welcome-screen', { timeout: 20000 })

// ── 导入一个从未编辑的 tricky.md，关闭标签不应弹保存提示（加载回显不得误判未保存）──
await page.locator('.toolbar-menu-btn', { has: page.locator('.ri-file-add-line') }).click({ force: true })
await wait(300)
const [chooser] = await Promise.all([
  page.waitForEvent('filechooser', { timeout: 10000 }),
  page.locator('.toolbar-submenu-item', { hasText: '打开文件' }).first().click({ force: true }),
])
await chooser.setFiles('/tmp/opc-tricky.md')
await page.waitForSelector('.ProseMirror', { timeout: 15000 })
await wait(1200)
const importedTab = page.locator('.meta-tab').last()
ok('导入文档出现标签', await importedTab.count() === 1)
await importedTab.hover(); await wait(150)
await importedTab.locator('.meta-tab-close').click(); await wait(500)
ok('未编辑的导入文档关闭不弹提示', await page.locator('.ui-modal', { hasText: '关闭文档之前需要保存' }).count() === 0)
ok('导入文档标签已收起', await page.locator('.meta-tab', { hasText: 'Tricky' }).count() === 0)

// ── 编辑过的文档关闭必须弹保存提示（真阳性仍成立）──
await page.keyboard.press('Control+n'); await wait(500)
await page.locator('.ProseMirror').click(); await page.keyboard.type('已编辑内容')
await wait(700)
const editedTab = page.locator('.meta-tab').last()
await editedTab.hover(); await wait(150)
await editedTab.locator('.meta-tab-close').click(); await wait(400)
ok('编辑过的文档关闭弹保存提示', await page.locator('.ui-modal', { hasText: '关闭文档之前需要保存' }).count() === 1)

console.log(`\n=== ${results.filter(Boolean).length}/${results.length} passed ===`)
await browser.close()
process.exit(results.every(Boolean) ? 0 : 1)

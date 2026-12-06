import { chromium } from 'playwright-core'
const results = []
const ok = (n, p) => { results.push(p); console.log(p ? 'ok  ' : 'FAIL', n) }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
const wait = ms => page.waitForTimeout(ms)
await page.goto('http://localhost:5173/')
await page.waitForSelector('.welcome-screen', { timeout: 30000 })

async function importTricky() {
  await page.locator('.toolbar-menu-btn', { has: page.locator('.ri-file-add-line') }).click({ force: true })
  await wait(300)
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 10000 }),
    page.locator('.toolbar-submenu-item', { hasText: '打开文件' }).first().click({ force: true }),
  ])
  await chooser.setFiles('/tmp/opc-tricky.md')
  await page.waitForSelector('.ProseMirror', { timeout: 20000 })
  await wait(1200)
}
await importTricky()
const tricky = page.locator('.meta-tab', { hasText: 'Tricky' })
await page.keyboard.press('Control+n'); await wait(700)
const tabs = page.locator('.meta-tab')
const n = await tabs.count()
await tricky.click(); await wait(900)
await tabs.nth(n - 1).click(); await wait(700)
await tricky.click(); await wait(900)
await tricky.hover(); await wait(150)
await tricky.locator('.meta-tab-close').click(); await wait(500)
ok('切换后关闭未编辑文档不弹提示', await page.locator('.ui-modal', { hasText: '关闭文档之前需要保存' }).count() === 0)

console.log(`\n=== ${results.filter(Boolean).length}/${results.length} passed ===`)
await browser.close()
process.exit(results.every(Boolean) ? 0 : 1)

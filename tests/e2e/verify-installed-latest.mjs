import { chromium } from 'playwright-core'
const results = []
const ok = (n, p, e='') => { results.push(p); console.log(p ? 'ok  ' : 'FAIL', n, e) }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
const errors = []
page.on('pageerror', e => errors.push(e.message))
const wait = ms => page.waitForTimeout(ms)
await page.goto('http://127.0.0.1:18080/', { waitUntil: 'load', timeout: 30000 })
await page.waitForSelector('.welcome-screen, .app-footer', { timeout: 20000 })
const health = await page.evaluate(async () => (await fetch('/api/health')).json())
ok('已安装 LPK 健康检查', health?.status === 'ok' && health?.version === '0.9.0', JSON.stringify(health))

// 新会话：清空本地存储后重新加载
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.welcome-screen', { timeout: 15000 })
await page.keyboard.press('Control+n'); await page.waitForSelector('.ProseMirror', { timeout: 15000 }); await wait(800)
await page.locator('.ProseMirror').click(); await page.keyboard.type('已安装实例检查')
await wait(600)
ok('已安装实例可编辑', (await page.locator('.ProseMirror').innerText()).includes('已安装实例检查'))

// 重命名
const tab = page.locator('.meta-tab').last()
await tab.locator('.meta-tab-title').dblclick(); await wait(300)
const input = tab.locator('.meta-tab-rename-input')
await input.fill('安装版文档'); await input.press('Enter'); await wait(400)
ok('已安装实例重命名生效', (await tab.innerText()).includes('安装版文档'))

// 密钥默认空 + about-links 已移除
await page.keyboard.press('Control+,'); await wait(500)
await page.locator('.settings-nav-row', { hasText: '模型管理' }).click(); await wait(500)
ok('已安装实例密钥列表为空', await page.locator('.saved-key-item').count() === 0)
await page.locator('.settings-nav-row', { hasText: '关于' }).click(); await wait(500)
ok('已安装实例无 about-links', await page.locator('.about-link-btn, .about-links').count() === 0)
await page.locator('.ui-modal-close').click(); await wait(400)
ok('无页面 JS 错误', errors.length === 0, errors.slice(0, 2).join(' | '))

console.log(`\n=== ${results.filter(Boolean).length}/${results.length} passed ===`)
await browser.close()
process.exit(results.every(Boolean) ? 0 : 1)

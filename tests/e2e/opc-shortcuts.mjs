import { chromium } from 'playwright-core'
const results = []
const ok = (n, p, e = '') => { results.push(p); console.log(p ? 'ok  ' : 'FAIL', n, e) }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } })
const wait = ms => page.waitForTimeout(ms)
await page.goto('http://127.0.0.1:4173/')
await page.waitForSelector('.welcome-screen', { timeout: 20000 })
await page.keyboard.press('Control+n'); await page.waitForSelector('.ProseMirror', { timeout: 15000 }); await wait(700)
await page.locator('.ProseMirror').first().click(); await wait(200)

// Ctrl+Shift+C：代码模式；再次切换回编辑
await page.keyboard.press('Control+Shift+C'); await wait(900)
ok('Ctrl+Shift+C 进入代码模式', await page.locator('.cm-editor').count() === 1)
await page.keyboard.press('Control+Shift+C'); await wait(900)
ok('Ctrl+Shift+C 切回编辑', await page.locator('.ProseMirror').count() === 1)

// Ctrl+Shift+O：大纲导航开关
await page.keyboard.press('Control+Shift+O'); await wait(700)
ok('Ctrl+Shift+O 打开大纲', await page.locator('.sidebar-outline').count() === 1)
await page.keyboard.press('Control+Shift+O'); await wait(500)
ok('Ctrl+Shift+O 关闭大纲', await page.locator('.sidebar-outline').count() === 0)

// Ctrl+Shift+R：阅读模式开关
await page.keyboard.press('Control+Shift+R'); await wait(1200)
ok('Ctrl+Shift+R 进入阅读模式', await page.locator('.read-mode-exit-btn').count() === 1)
await page.keyboard.press('Control+Shift+R'); await wait(900)
ok('Ctrl+Shift+R 切回编辑', await page.locator('.ProseMirror').count() === 1)

// Ctrl+Shift+P：预览开关（默认可能开，断言翻转即可）
const pvBefore = await page.locator('.sidebar-preview').count()
await page.keyboard.press('Control+Shift+P'); await wait(900)
const pvAfter = await page.locator('.sidebar-preview').count()
ok('Ctrl+Shift+P 切换预览', (pvBefore > 0) !== (pvAfter > 0), `${pvBefore}->${pvAfter}`)
await page.keyboard.press('Control+Shift+P'); await wait(700)

// Ctrl+Shift+D：打开文件夹批量导入（触发文件选择器）
const fc = page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null)
await page.keyboard.press('Control+Shift+D')
const chooser = await fc
ok('Ctrl+Shift+D 触发文件夹导入', !!chooser)

console.log(`\n=== SHORTCUTS ${results.filter(Boolean).length}/${results.length} passed ===`)
await browser.close()
process.exit(results.every(Boolean) ? 0 : 1)

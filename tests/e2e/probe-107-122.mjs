import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const port = await new Promise((res) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)) }) })
const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break } catch {} await sleep(500) }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' }); await sleep(1000)
console.log('footer', await page.evaluate(() => {
  const f = document.querySelector('.app-footer'); const b = document.querySelector('.app-footer-brand')
  return { h: f?.getBoundingClientRect().height, brandFont: b ? getComputedStyle(b).fontSize : null }
}))
console.log('welcome', await page.evaluate(() => ({
  welcome: document.querySelectorAll('.welcome-screen').length,
  library: document.querySelectorAll('.sidebar-library').length,
  formatPE: getComputedStyle(document.querySelector('.toolbar-btn[aria-label="粗体"]')).pointerEvents,
  libPE: getComputedStyle(document.querySelector('.toolbar-btn[aria-label="文档库"]')).pointerEvents,
})))
await page.locator('.toolbar-btn[aria-label="文档库"]').click(); await sleep(700)
console.log('after library click', await page.evaluate(() => ({
  welcome: document.querySelectorAll('.welcome-screen').length,
  library: document.querySelectorAll('.sidebar-library').length,
  footerBtns: Array.from(document.querySelectorAll('.sidebar-library .library-add-folder-btn')).map(b => b.textContent.trim()),
})))
await page.screenshot({ path: '/tmp/opc/welcome-library.png' })
await page.locator('.sidebar-library .sidebar-close-btn').click(); await sleep(400)

// create doc + left layout for rail hover
await page.keyboard.press('Control+n'); await sleep(1200)
await page.keyboard.press('Control+,'); await sleep(600)
await page.locator('.settings-nav-row', { hasText: '主题设置' }).click(); await sleep(300)
await page.locator('.layout-card', { hasText: '侧边栏模式' }).click(); await sleep(800)
await page.locator('.ui-modal-close').click(); await sleep(600)
const railBtn = page.locator('.rail-btn[aria-label="文档库"]').first()
await railBtn.hover(); await sleep(300)
console.log('rail hover', await railBtn.evaluate((el) => {
  const before = getComputedStyle(el, '::before')
  return { width: el.getBoundingClientRect().width, bg: before.backgroundColor, shadow: before.boxShadow }
}))
await page.screenshot({ path: '/tmp/opc/rail-hover.png' })

// export dialog docx desc
await page.locator('.rail-btn[aria-label="导出"]').click(); await sleep(800)
console.log('export desc', await page.locator('.ud-chip-desc').allInnerTexts())
await browser.close(); server.kill()

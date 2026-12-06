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
await page.addInitScript(() => {
  localStorage.setItem('lzeditor-theme', 'light')
  const s = JSON.parse(localStorage.getItem('lzeditor-settings') || '{}'); s.theme = 'light'
  localStorage.setItem('lzeditor-settings', JSON.stringify(s))
})
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' })
await sleep(1000)
await page.keyboard.press('Control+n'); await sleep(1200)
const ed = page.locator('.lzeditor-editor-shell .ProseMirror').first()
await ed.click(); await sleep(200)
await page.keyboard.type('# 标题'); await page.keyboard.press('Enter'); await page.keyboard.type('正文'); await sleep(800)

const base = await page.evaluate(() => {
  const bar = document.querySelector('.document-meta-bar')
  const title = document.querySelector('.meta-tab-title')
  return { metaBarHeight: bar?.getBoundingClientRect().height, metaTitleAttr: title?.getAttribute('title') }
})

await page.locator('.app-footer-btn[data-title="大纲"]').click(); await sleep(700)
const outline = await page.evaluate(() => {
  const footer = document.querySelector('.outline-footer')
  const sc = getComputedStyle(footer)
  return { bg: sc.backgroundColor, borderTop: sc.borderTopColor }
})
await page.locator('.app-footer-btn[data-title="大纲"]').click(); await sleep(400)

await page.locator('.app-footer-btn[data-title="即时预览"]').click(); await sleep(800)
const preview = await page.evaluate(() => ({
  header: document.querySelector('.sidebar-preview .sidebar-header')?.textContent,
}))
await page.locator('.app-footer-btn[data-title="即时预览"]').click(); await sleep(400)

await page.locator('.toolbar-btn', { has: page.locator('.ri-archive-2-line') }).click(); await sleep(700)
const library = await page.evaluate(() => ({
  closeTitle: document.querySelector('.sidebar-library .sidebar-close-btn')?.getAttribute('title'),
}))
await page.locator('.sidebar-library .sidebar-close-btn').click(); await sleep(500)

await page.locator('.toolbar-menu-btn', { has: page.locator('.ri-eye-2-fill') }).click(); await sleep(300)
await page.locator('.toolbar-submenu-item', { hasText: '阅读模式' }).click(); await sleep(1000)
const read = await page.evaluate(() => {
  const btn = document.querySelector('.read-mode-exit-btn')
  const st = btn ? getComputedStyle(btn) : null
  const fontBtns = Array.from(document.querySelectorAll('.read-mode-toolbar .read-tool-btn')).slice(0, 3).map(el => ({ text: el.textContent, title: el.getAttribute('title'), aria: el.getAttribute('aria-label') }))
  return { cls: btn?.className, padding: st?.padding, fontSize: st?.fontSize, bg: st?.backgroundColor, fontBtns }
})
console.log(JSON.stringify({ base, outline, preview, library, read }, null, 2))
await browser.close(); server.kill()

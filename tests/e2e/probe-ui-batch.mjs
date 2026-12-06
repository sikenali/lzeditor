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
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' })
await sleep(1200)
console.log('welcome', await page.evaluate(() => ({
  welcome: document.querySelectorAll('.welcome-screen').length,
  toolbar: document.querySelectorAll('.toolbar').length,
  footer: document.querySelectorAll('.app-footer').length,
  meta: document.querySelectorAll('.document-meta-bar').length,
})))
await page.screenshot({ path: '/tmp/opc/welcome-only.png' })

// left layout
await page.keyboard.press('Control+,'); await sleep(700)
await page.locator('.settings-nav-row', { hasText: '主题设置' }).click(); await sleep(400)
await page.locator('.layout-card', { hasText: '侧边栏模式' }).click(); await sleep(900)
await page.locator('.ui-modal-close').click(); await sleep(700)
await page.keyboard.press('Control+n'); await sleep(1300)
// open README
await page.locator('.rail-btn', { has: page.locator('.ri-archive-2-line') }).click(); await sleep(700)
await page.locator('.library-tree-item.doc-item', { hasText: 'README.md' }).first().click(); await sleep(1500)
await page.locator('.sidebar-library .sidebar-close-btn').click().catch(() => {}); await sleep(500)

// style mode
await page.locator('.app-footer-btn[data-title="样式预览"]').click(); await sleep(1600)
console.log('style left bar', await page.evaluate(() => {
  const bar = document.querySelector('.device-preview-bar'); const r = bar?.getBoundingClientRect()
  return { x: r?.x, y: r?.y, w: r?.width, h: r?.height, display: bar ? getComputedStyle(bar).display : null, dir: bar ? getComputedStyle(bar).flexDirection : null }
}))
await page.screenshot({ path: '/tmp/opc/style-left-vertical.png' })
await page.locator('.app-footer-btn[data-title="样式预览"]').click(); await sleep(800)

// read mode
await page.locator('.rail-btn', { has: page.locator('.ri-eye-2-fill') }).click(); await sleep(300)
await page.locator('.toolbar-submenu-item', { hasText: '阅读模式' }).click(); await sleep(1600)
console.log('read left bar', await page.evaluate(() => {
  const bar = document.querySelector('.read-mode-toolbar'); const r = bar?.getBoundingClientRect()
  return { x: r?.x, y: r?.y, w: r?.width, h: r?.height, dir: bar ? getComputedStyle(bar).flexDirection : null, scroll: document.querySelector('.read-mode-body')?.scrollHeight }
}))
await page.screenshot({ path: '/tmp/opc/read-left-vertical.png' })
await page.locator('.read-mode-exit-btn').click(); await sleep(1000)

// AI panel
await page.locator('.rail-btn', { has: page.locator('.ri-openai-fill') }).click(); await sleep(900)
console.log('ai quick', await page.evaluate(() => {
  const row = document.querySelector('.ai-chat-quick-actions'); const tags = Array.from(document.querySelectorAll('.ai-chat-quick-tag'))
  return { rowW: row?.clientWidth, scrollW: row?.scrollWidth, tags: tags.length, tagW: tags.map(t => t.getBoundingClientRect().width), titles: tags.map(t => t.getAttribute('title')) }
}))
await page.screenshot({ path: '/tmp/opc/ai-quick-one-line.png' })
await page.locator('.rail-btn', { has: page.locator('.ri-openai-fill') }).click(); await sleep(500)

// history
await page.keyboard.press('Control+s'); await sleep(1600)
await page.locator('.rail-btn', { has: page.locator('.ri-history-fill') }).click(); await sleep(1600)
console.log('history doc', await page.evaluate(() => {
  const doc = document.querySelector('.history-preview-doc'); const md = document.querySelector('.history-preview-doc .md-doc')
  return { docW: doc?.getBoundingClientRect().width, maxW: doc ? getComputedStyle(doc).maxWidth : null, mdW: md?.getBoundingClientRect().width }
}))
await page.screenshot({ path: '/tmp/opc/history-width.png' })
await browser.close(); server.kill()

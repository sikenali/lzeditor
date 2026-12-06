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
const lines = ['# 第一章', '', '正文一', '', '## 第一节', '', ...Array(30).fill('填充段落内容。'), '', '# 第二章', '', '正文二', '', '## 第二节', '', ...Array(30).fill('更多填充内容。')]
for (const line of lines) { await page.keyboard.type(line); await page.keyboard.press('Enter') }
await sleep(1200)
await page.locator('.app-footer-btn[data-title="样式预览"]').click(); await sleep(1500)
await page.locator('.app-footer-btn[data-title="大纲"]').click(); await sleep(700)
const before = await page.evaluate(() => {
  const sc = document.querySelector('.style-read-scroll')
  const ids = Array.from(document.querySelectorAll('.style-read-acks h1,.style-read-acks h2,.style-read-acks h3')).map(el => ({ tag: el.tagName, id: el.id, text: (el.textContent||'').slice(0,20) }))
  const outline = Array.from(document.querySelectorAll('.outline-jump-btn')).map(el => ({ text: (el.textContent||'').slice(0,20), title: el.getAttribute('title'), id: null }))
  return { scrollTop: sc?.scrollTop, scrollHeight: sc?.scrollHeight, clientHeight: sc?.clientHeight, ids, outline }
})
console.log('BEFORE', JSON.stringify(before, null, 2))
// click second outline item
await page.locator('.outline-jump-btn').nth(1).click()
await sleep(1200)
const after = await page.evaluate(() => {
  const sc = document.querySelector('.style-read-scroll')
  return { scrollTop: sc?.scrollTop, active: Array.from(document.querySelectorAll('.outline-jump-btn.current')).map(el => el.textContent) }
})
console.log('AFTER', JSON.stringify(after, null, 2))
await page.screenshot({ path: '/tmp/opc/style-outline-jump.png' })
await browser.close(); server.kill()

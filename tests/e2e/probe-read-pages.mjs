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
await sleep(1000)
await page.keyboard.press('Control+n'); await sleep(1200)
const ed = page.locator('.lzeditor-editor-shell .ProseMirror').first()
await ed.click(); await sleep(200)
const lines = ['# 第一章', '', '正文一', '', '## 第一节', '', ...Array(60).fill('填充段落内容，用于撑开分页。'), '', '# 第二章', '', '正文二', '', '## 第二节', '', ...Array(60).fill('更多填充内容，用于撑开分页。')]
for (const line of lines) { await page.keyboard.type(line); await page.keyboard.press('Enter') }
await sleep(1500)
await page.locator('.toolbar-menu-btn', { has: page.locator('.ri-eye-2-fill') }).click(); await sleep(300)
await page.locator('.toolbar-submenu-item', { hasText: '阅读模式' }).click(); await sleep(1800)
const info = await page.evaluate(() => {
  const pages = Array.from(document.querySelectorAll('.read-page'))
  const spreads = Array.from(document.querySelectorAll('.read-spread'))
  return {
    pages: pages.map(p => ({ cls: p.className, kids: Array.from(p.children).map(c => c.tagName + '.' + c.className), textLen: (p.textContent || '').length, mdDocCount: p.querySelectorAll('.md-doc').length })),
    spreads: spreads.map(s => s.className),
    toolbarPos: document.querySelector('.read-mode-toolbar')?.getBoundingClientRect(),
    bodyPos: document.querySelector('.read-mode-body')?.getBoundingClientRect(),
  }
})
console.log(JSON.stringify(info, null, 2))
await page.screenshot({ path: '/tmp/opc/read-pages.png' })
await browser.close(); server.kill()

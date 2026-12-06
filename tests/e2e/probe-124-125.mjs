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
await page.keyboard.press('Control+n'); await sleep(1200)
const ed = page.locator('.lzeditor-editor-shell .ProseMirror').first(); await ed.click(); await sleep(200)
for (const line of ['# 标题一', '', '正文', '', '## 标题二', '', ...Array(20).fill('填充段落。')]) { await page.keyboard.type(line); await page.keyboard.press('Enter') }
await sleep(1200)
console.log('rail title attrs', await page.locator('.scroll-rail__marker').evaluateAll(els => els.map(e => e.getAttribute('title')).slice(0, 3)))
await page.locator('.app-footer-btn[data-title="即时预览"]').click(); await sleep(200)
console.log('rail class in', await page.locator('.scroll-rail').first().getAttribute('class'))
await sleep(800)
await page.locator('.app-footer-btn[data-title="即时预览"]').click(); await sleep(200)
console.log('rail class out', await page.locator('.scroll-rail').first().getAttribute('class'))
await sleep(800)

// split setting
await page.keyboard.press('Control+,'); await sleep(700)
await page.locator('.settings-nav-row', { hasText: '个性设置' }).click(); await sleep(400)
await page.locator('.settings-subtab', { hasText: '编辑设置' }).click(); await sleep(500)
const sw = page.locator('.settings-panel-shell').locator('text="显示模式"').locator('xpath=ancestor::*[.//button[@role="switch"]][1]').locator('button[role="switch"]')
console.log('split switch before', await sw.getAttribute('aria-checked'))
await sw.click(); await sleep(400)
console.log('split switch after', await sw.getAttribute('aria-checked'))
await page.locator('.ui-modal-close').click(); await sleep(900)
console.log('split dom', await page.evaluate(() => ({ split: document.querySelectorAll('.edit-code-split').length, milk: document.querySelectorAll('.edit-code-split .lzeditor-editor-shell').length, code: document.querySelectorAll('.edit-code-split .code-editor-shell').length })))
await page.screenshot({ path: '/tmp/opc/split-edit-code.png' })

// style mode classes
await page.locator('.app-footer-btn[data-title="样式预览"]').click(); await sleep(1500)
console.log('style classes', await page.evaluate(() => ({ pane: document.querySelectorAll('.style-main-col.preview-pane').length, doc: document.querySelectorAll('.style-read-acks.preview-doc').length })))
await page.screenshot({ path: '/tmp/opc/style-inherit.png' })
await page.locator('.app-footer-btn[data-title="样式预览"]').click(); await sleep(800)

// read mode classes
await page.locator('.toolbar-menu-btn', { has: page.locator('.ri-eye-2-fill') }).click(); await sleep(300)
await page.locator('.toolbar-submenu-item', { hasText: '阅读模式' }).click(); await sleep(1400)
console.log('read classes', await page.evaluate(() => ({ pane: document.querySelectorAll('.read-mode-inline.preview-pane').length, doc: document.querySelectorAll('.read-article-body.preview-doc').length })))
await page.screenshot({ path: '/tmp/opc/read-inherit.png' })
await page.locator('.read-mode-exit-btn').click(); await sleep(800)

// left layout
await page.keyboard.press('Control+,'); await sleep(700)
await page.locator('.settings-nav-row', { hasText: '主题设置' }).click(); await sleep(300)
await page.locator('.layout-card', { hasText: '侧边栏模式' }).click(); await sleep(800)
await page.locator('.ui-modal-close').click(); await sleep(800)
await page.locator('.app-footer-btn[data-title="样式预览"]').click(); await sleep(1500)
const styleBar = page.locator('.device-preview-bar')
await styleBar.locator('[data-tip="公众号"]').hover(); await sleep(300)
console.log('style bar left', await styleBar.evaluate(el => ({ w: el.getBoundingClientRect().width, texts: Array.from(el.querySelectorAll('.sidebar-wechat-btn span:not(.remix),.style-action-btn span:not(.remix),.device-platform-tab span:not(.remix)')).map(s => ({ text: s.textContent, display: getComputedStyle(s).display })) })))
await page.screenshot({ path: '/tmp/opc/style-left-icons.png' })
await page.locator('.app-footer-btn[data-title="样式预览"]').click(); await sleep(800)
await page.locator('.rail-btn', { has: page.locator('.ri-eye-2-fill') }).click(); await sleep(300)
await page.locator('.toolbar-submenu-item', { hasText: '阅读模式' }).click(); await sleep(1400)
const readBar = page.locator('.read-mode-toolbar')
await readBar.locator('[data-tip="上一页"]').hover(); await sleep(300)
console.log('read bar left', await readBar.evaluate(el => ({ w: el.getBoundingClientRect().width, value: el.querySelector('.read-font-size-value')?.textContent, texts: Array.from(el.querySelectorAll('.read-tool-btn > span:not(.remix)')).map(s => ({ text: s.textContent, display: getComputedStyle(s).display })) })))
await page.screenshot({ path: '/tmp/opc/read-left-icons.png' })
await browser.close(); server.kill()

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
await page.locator('.toolbar-btn', { has: page.locator('.ri-archive-2-line') }).click(); await sleep(700)
console.log('sidebar count', await page.locator('.sidebar-library').count(), 'modals', await page.locator('.ui-modal').count(), 'welcome', await page.locator('.welcome-screen').count(), 'toolbar btns', await page.locator('.toolbar-btn').count())
await page.locator('.library-add-folder-btn', { hasText: '添加文档库' }).first().click(); await sleep(700)
console.log('dialog open', await page.locator('.ui-modal').count(), 'select', await page.locator('.ud-select-lib').count())
await page.locator('.ui-modal .ud-btn--primary', { hasText: '新建文档库' }).click(); await sleep(700)
const libs = await page.evaluate(() => {
  const raw = localStorage.getItem('lzeditor-catalog'); const c = raw ? JSON.parse(raw) : null
  return c?.docLibraries
})
console.log('after new library', libs, 'tree labels', await page.locator('.ui-modal .library-tree-item .tree-label').allInnerTexts())
// click Library 2 folder to focus
const libRow = page.locator('.ui-modal .library-tree-item', { hasText: 'Library 2' }).first()
await libRow.click(); await sleep(400)
console.log('lib row class', await libRow.getAttribute('class'))
// hover and actions
await libRow.hover(); await sleep(300)
console.log('lib actions', await libRow.locator('.tree-delete-btn').count(), await libRow.locator('.tree-rename-btn').count())
// new file should keep dialog open and belong to Library 2
await page.locator('.ui-modal .ud-btn--primary', { hasText: '新建文件' }).click(); await sleep(900)
console.log('after new file dialog open', await page.locator('.ui-modal').count())
const catalog = await page.evaluate(() => JSON.parse(localStorage.getItem('lzeditor-catalog') || 'null'))
console.log('docs', catalog?.docs.map(d => ({ title: d.title, libraryId: d.libraryId, path: d.path })))
console.log('tree labels2', await page.locator('.ui-modal .library-tree-item .tree-label').allInnerTexts())
await page.screenshot({ path: '/tmp/opc/library-dialog-115.png' })
const libRow2 = page.locator('.ui-modal .library-tree-item', { hasText: 'Library 2' }).first()
await libRow2.hover(); await sleep(200)
await libRow2.locator('.tree-delete-btn').click(); await sleep(400)
console.log('confirm checkbox', await page.locator('.confirm-checkbox input').count())
await page.locator('.confirm-checkbox input').check(); await sleep(200)
await page.locator('.ui-modal').getByRole('button', { name: '确认删除' }).click(); await sleep(800)
const catalog2 = await page.evaluate(() => JSON.parse(localStorage.getItem('lzeditor-catalog') || 'null'))
console.log('after delete library docs', catalog2?.docs.map(d => ({ title: d.title, libraryId: d.libraryId })), 'libs', catalog2?.docLibraries)
await browser.close(); server.kill()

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
// open library and README
await page.locator('.toolbar-btn', { has: page.locator('.ri-archive-2-line') }).click(); await sleep(700)
await page.locator('.library-tree-item.doc-item', { hasText: 'README.md' }).first().click(); await sleep(1400)
await page.locator('.sidebar-library .sidebar-close-btn').click().catch(() => {}); await sleep(500)
await page.locator('.toolbar-btn', { has: page.locator('.ri-list-unordered') }).click(); await sleep(700)
const footerText = () => page.locator('.app-footer-right').innerText()
const currentOutline = () => page.locator('.outline-jump-btn.current').allInnerTexts()
console.log('initial footer', await footerText(), 'outline', await currentOutline())

// click LPK 部署 heading in editor
const h = page.locator('.ProseMirror h3', { hasText: 'LPK 部署' }).first()
console.log('h3 count', await page.locator('.ProseMirror h3').count())
await h.scrollIntoViewIfNeeded(); await sleep(500)
const box = await h.boundingBox()
for (const [label, fx] of [['left', 0.1], ['center', 0.5], ['right', 0.9]]) {
  console.log('at '+label, await page.evaluate(({x,y}) => { const el=document.elementFromPoint(x,y); return el ? el.tagName+'.'+el.className+' text='+(el.textContent||'').slice(0,20) : null }, {x: box.x + box.width * fx, y: box.y + box.height / 2}))
  await page.mouse.click(box.x + box.width * fx, box.y + box.height / 2); await sleep(500)
  console.log('click '+label, await footerText(), await currentOutline(), await page.evaluate(() => { const s=window.getSelection(); return s?.anchorNode?.parentElement?.tagName + ':' + (s?.anchorNode?.textContent||'').slice(0,20) }))
}
await page.keyboard.press('End'); await sleep(300)
await page.keyboard.type('X'); await sleep(500)
console.log('after typing footer', await footerText())
await page.keyboard.press('Backspace'); await sleep(300)
console.log('after editor click footer', await footerText(), 'outline', await currentOutline())
console.log('dom selection', await page.evaluate(() => { const s=window.getSelection(); return { text: s?.anchorNode?.textContent?.slice(0,30), parent: s?.anchorNode?.parentElement?.tagName + '.' + s?.anchorNode?.parentElement?.className, offset: s?.anchorOffset } }))

const para = page.locator('.ProseMirror p', { hasText: '一款专门' }).first()
await para.click(); await sleep(700)
console.log('after paragraph click footer', await footerText(), 'outline', await currentOutline())
// click outline item LPK 部署
await page.locator('.outline-jump-btn', { hasText: 'LPK 部署' }).click(); await sleep(900)
console.log('after outline click footer', await footerText(), 'outline', await currentOutline())
await page.screenshot({ path: '/tmp/opc/outline-sync.png' })
await browser.close(); server.kill()

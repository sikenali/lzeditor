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
await page.locator('.toolbar-btn', { has: page.locator('.ri-archive-2-line') }).click(); await sleep(700)
await page.locator('.library-tree-item.doc-item', { hasText: 'README.md' }).first().click(); await sleep(1400)
await page.locator('.sidebar-library .sidebar-close-btn').click().catch(() => {}); await sleep(500)

// ── 编辑模式 ground truth ──
const editorH2 = await page.evaluate(() => {
  const h2 = document.querySelector('.ProseMirror h2'); if (!h2) return null
  const cs = getComputedStyle(h2); const before = getComputedStyle(h2, '::before')
  return { size: cs.fontSize, weight: cs.fontWeight, before: before.content, borderBottom: cs.borderBottomWidth, textAlign: cs.textAlign }
})
const editorH3 = await page.evaluate(() => {
  const h3 = document.querySelector('.ProseMirror h3'); if (!h3) return null
  const cs = getComputedStyle(h3); const before = getComputedStyle(h3, '::before')
  return { size: cs.fontSize, weight: cs.fontWeight, before: before.content, borderLeft: cs.borderLeftWidth + ' ' + cs.borderLeftColor }
})
console.log('EDITOR h2:', JSON.stringify(editorH2), 'h3:', JSON.stringify(editorH3))

// ── 进入幻灯片模式 ──
await page.locator('button[aria-label="模式"]').click(); await sleep(700)
await page.locator('.toolbar-submenu-item', { hasText: '幻灯片模式' }).first().click(); await sleep(1500)
console.log('inSlide:', await page.evaluate(() => !!document.querySelector('.slide-mode')))

// 遍历幻灯片，收集 h1/h2/h3 计算样式，确认与编辑器一致
const seen = {}
for (let i = 0; i < 40; i++) {
  const info = await page.evaluate(() => {
    const content = document.querySelector('.slide-content')
    if (!content) return null
    const probe = (sel) => {
      const el = content.querySelector(sel); if (!el) return null
      const cs = getComputedStyle(el); const before = getComputedStyle(el, '::before')
      return { size: cs.fontSize, weight: cs.fontWeight, before: before.content, textAlign: cs.textAlign, borderBottom: cs.borderBottomWidth, borderLeft: cs.borderLeftWidth, color: cs.color, bg: getComputedStyle(document.querySelector('.slide-mode')).backgroundColor }
    }
    return { h1: probe('h1'), h2: probe('h2'), h3: probe('h3'), slideBg: getComputedStyle(document.querySelector('.slide-mode')).backgroundColor }
  })
  if (!info) break
  for (const k of ['h1', 'h2', 'h3']) if (info[k]) seen[k] = seen[k] || info[k]
  const next = await page.evaluate(() => document.querySelector('.slide-page-indicator')?.textContent)
  const hasNext = await page.evaluate(() => { const b = document.querySelector('.slide-nav-next, [aria-label*="下一张"], .slide-next'); return b ? !b.disabled : true })
  await page.keyboard.press('ArrowDown'); await sleep(400)
  // stop when page indicator no longer changes (reached end)
  const after = await page.evaluate(() => document.querySelector('.slide-page-indicator')?.textContent)
  if (after === next) break
}
console.log('SLIDE h1:', JSON.stringify(seen.h1))
console.log('SLIDE h2:', JSON.stringify(seen.h2))
console.log('SLIDE h3:', JSON.stringify(seen.h3))

// 深色内容主题下正文可读
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await sleep(500)
const dark = await page.evaluate(() => {
  const content = document.querySelector('.slide-content')
  return { textColor: content ? getComputedStyle(content).color : null, bg: getComputedStyle(document.querySelector('.slide-mode')).backgroundColor }
})
console.log('DARK:', JSON.stringify(dark))
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light')); await sleep(400)

// 回第一张截图
await page.keyboard.press('Home'); await sleep(600)
await page.screenshot({ path: '/tmp/opc/slide-verify.png' })
console.log('screenshot: /tmp/opc/slide-verify.png')

await browser.close(); server.kill()

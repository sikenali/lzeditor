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
for (const line of ['# 标题','','```js','const a = 1','```','']){ await page.keyboard.type(line); await page.keyboard.press('Enter') }
await sleep(800)
await page.locator('.toolbar-menu-btn', { has: page.locator('.ri-add-circle-line') }).click(); await sleep(300)
await page.locator('.toolbar-submenu-item', { hasText: '代码块' }).click()
await page.waitForSelector('.ui-modal textarea', { timeout: 10000 }); await sleep(700)
const info = await page.evaluate(() => {
  const pre = document.querySelector('.ui-modal pre')
  const code = document.querySelector('.ui-modal pre code')
  const kw = document.querySelector('.ui-modal .hljs-keyword')
  const st = (el) => el ? { bg: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color, inline: el.getAttribute('style'), cls: el.className } : null
  const kws = Array.from(document.querySelectorAll('.hljs-keyword')).map((el) => ({ text: el.textContent, parent: el.parentElement?.tagName + '.' + el.parentElement?.className, bg: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color, rect: el.getBoundingClientRect().top }))
  const wrapper = document.querySelector('.code-block-wrapper')
  const edPre = wrapper?.querySelector('pre')
  const chain = []
  let node = document.querySelector('.hljs-keyword')
  while (node && node.nodeType === 1) { chain.push({ tag: node.tagName, cls: String(node.className).slice(0,40), bg: getComputedStyle(node).backgroundColor }); node = node.parentElement }
  const codeEl = document.querySelector('.preview-doc code.hljs')
  const matches = []
  for (const sheet of Array.from(document.styleSheets)) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    for (const rule of Array.from(rules)) {
      if (rule.selectorText && rule.style && rule.style.background) {
        try { if (codeEl.matches(rule.selectorText)) matches.push({ sel: rule.selectorText.slice(0,120), bg: rule.style.background, imp: rule.style.getPropertyPriority('background') }) } catch {}
      }
    }
  }
  return {
    matches,
    chain,
    codeThemeBg: getComputedStyle(document.documentElement).getPropertyValue('--code-theme-bg'),
    codeThemeFg: getComputedStyle(document.documentElement).getPropertyValue('--code-theme-fg'),
    wrapper: wrapper ? { bg: getComputedStyle(wrapper).backgroundColor, inline: wrapper.getAttribute('style') } : null,
    edPre: edPre ? { bg: getComputedStyle(edPre).backgroundColor } : null,
    pre: st(pre), code: st(code), kw: st(kw), kws,
    mac: JSON.parse(localStorage.getItem('lzeditor-settings') || '{}').macCodeBlock,
    codeTheme: JSON.parse(localStorage.getItem('lzeditor-settings') || '{}').codeTheme,
  }
})
console.log(JSON.stringify(info, null, 2))
await page.mouse.move(720, 500); await page.mouse.wheel(0, 900); await sleep(500)
await page.screenshot({ path: '/tmp/opc/light-code-dialog.png' })
await browser.close(); server.kill()

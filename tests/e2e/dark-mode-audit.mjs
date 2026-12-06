/**
 * 深色模式全界面审查（临时脚本，非断言测试）。
 *
 * 目标：以 dark 主题启动真实浏览器，逐屏打开用户可见界面，截图并扫描
 * 文字/图标/边框与背景的对比度，输出问题清单。
 *
 * 跑法：node tests/e2e/dark-mode-audit.mjs
 * 产出：/tmp/opc/dark-audit/*.png 与 report.json
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const THEME = process.env.AUDIT_THEME === 'light' ? 'light' : 'dark'
const OUT = `/tmp/opc/${THEME}-audit`
mkdirSync(OUT, { recursive: true })

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)
const chromePath = CHROME_CANDIDATES.find((p) => existsSync(p))
if (!chromePath) { console.log('未找到 Chrome'); process.exit(0) }

const freePort = () => new Promise((resolve) => {
  const s = createServer()
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)) })
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitReady(url) {
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(url)).ok) return } catch {}
    await sleep(500)
  }
  throw new Error('预览服务器未就绪')
}

// ── 页面内扫描器 ────────────────────────────────────────────────────────────
function scanPage() {
  const parse = (str) => {
    const m = /rgba?\(([^)]+)\)/.exec(str || '')
    if (!m) return null
    const parts = m[1].split(',').map((v) => parseFloat(v.trim()))
    if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 }
  }
  const blend = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a)
    if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 }
    return {
      r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / a,
      g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / a,
      b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / a,
      a,
    }
  }
  const lum = (c) => {
    const f = (v) => {
      const s = v / 255
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
  }
  const ratio = (a, b) => {
    const l1 = lum(a), l2 = lum(b)
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
  }
  const toHex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

  const isVisible = (el) => {
    const st = getComputedStyle(el)
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) return false
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false
    return true
  }

  const bgCache = new Map()
  const effectiveBg = (el) => {
    if (bgCache.has(el)) return bgCache.get(el)
    const chain = []
    let node = el
    while (node && node.nodeType === 1) {
      const st = getComputedStyle(node)
      const c = parse(st.backgroundColor)
      if (c && c.a > 0) chain.push(c)
      node = node.parentElement
    }
    let acc = { r: 255, g: 255, b: 255, a: 1 }
    const bodyBg = parse(getComputedStyle(document.body).backgroundColor)
    if (bodyBg && bodyBg.a > 0.5) acc = bodyBg
    for (let i = chain.length - 1; i >= 0; i--) acc = blend(chain[i], acc)
    bgCache.set(el, acc)
    return acc
  }

  const ownText = (el) => {
    let t = ''
    for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue
    return t.trim()
  }

  const issues = []
  const all = Array.from(document.querySelectorAll('body *'))
  for (const el of all) {
    if (!isVisible(el)) continue
    const tag = el.tagName.toLowerCase()
    if (['script', 'style', 'noscript', 'svg', 'path', 'canvas'].includes(tag)) continue
    const st = getComputedStyle(el)
    const text = ownText(el)
    const isIcon = tag === 'i' && /(^|\s)ri-/.test(el.className)
    if (!text && !isIcon) continue
    if (text && text.length > 120) continue

    const fgRaw = parse(st.color)
    if (!fgRaw) continue
    const bg = effectiveBg(el)
    const fg = blend(fgRaw, bg)
    const cr = ratio(fg, bg)
    const size = parseFloat(st.fontSize) || 14
    const weight = parseInt(st.fontWeight, 10) || 400
    const large = size >= 24 || (size >= 18.66 && weight >= 700)
    const threshold = large ? 3 : 4.5
    if (cr < threshold) {
      const label = (text || '').slice(0, 40).replace(/\s+/g, ' ')
      issues.push({
        kind: 'text',
        tag,
        cls: String(el.className || '').slice(0, 90),
        text: label,
        icon: isIcon ? el.className : undefined,
        fg: toHex(fg),
        bg: toHex(bg),
        ratio: +cr.toFixed(2),
        size,
        weight,
        threshold,
      })
    }

    // 边框/线条：与自身背景几乎同色视为不可见
    const bw = parseFloat(st.borderTopWidth) + parseFloat(st.borderRightWidth) +
      parseFloat(st.borderBottomWidth) + parseFloat(st.borderLeftWidth)
    if (bw > 0) {
      const bc = parse(st.borderTopColor)
      if (bc && bc.a > 0.1) {
        const bc2 = blend(bc, bg)
        const br = ratio(bc2, bg)
        if (br < 1.15 && br > 0.01) {
          issues.push({
            kind: 'border',
            tag,
            cls: String(el.className || '').slice(0, 90),
            border: toHex(bc2),
            bg: toHex(bg),
            ratio: +br.toFixed(2),
          })
        }
      }
    }
  }

  // 控件表面异常发白（深色页面里出现近白实心块）
  const brightSurfaces = []
  for (const el of Array.from(document.querySelectorAll('button, input, textarea, select, [class*="btn"], [class*="card"], [class*="panel"], [class*="dialog"]'))) {
    if (!isVisible(el)) continue
    const st = getComputedStyle(el)
    const c = parse(st.backgroundColor)
    if (!c || c.a < 0.5) continue
    if (lum(c) > 0.55) {
      brightSurfaces.push({
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 90),
        bg: toHex(c),
      })
    }
  }

  return { issues, brightSurfaces }
}

// ── 启动 ────────────────────────────────────────────────────────────────────
const port = await freePort()
const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
  cwd: ROOT, stdio: 'ignore',
})
await waitReady(`http://127.0.0.1:${port}/`)

const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message))
await page.addInitScript((theme) => {
  localStorage.setItem('lzeditor-theme', theme)
  const s = JSON.parse(localStorage.getItem('lzeditor-settings') || '{}')
  s.theme = theme
  localStorage.setItem('lzeditor-settings', JSON.stringify(s))
}, THEME)
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 60000 })
await sleep(1200)

const report = []
async function capture(name, opts = {}) {
  await sleep(opts.wait || 500)
  try { await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false }) } catch (e) { console.log('shot fail', name, e.message) }
  let res
  try { res = await page.evaluate(scanPage) } catch (e) { console.log('scan fail', name, e.message); return }
  const entry = { name, issues: res.issues, brightSurfaces: res.brightSurfaces }
  report.push(entry)
  console.log(`\n### ${name}: text/border issues=${res.issues.length}, bright=${res.brightSurfaces.length}`)
  for (const i of res.issues.slice(0, 18)) {
    if (i.kind === 'text') console.log(`  T ${i.ratio} ${i.fg} on ${i.bg} <${i.size}px/${i.weight}> ${i.tag}.${i.cls} :: ${i.text || i.icon}`)
    else console.log(`  B ${i.ratio} border ${i.border} on ${i.bg} ${i.tag}.${i.cls}`)
  }
  for (const b of res.brightSurfaces.slice(0, 8)) console.log(`  WHITE ${b.bg} ${b.tag}.${b.cls}`)
}

const style = (loc, ps) => loc.evaluate((el, ps) => {
  const c = getComputedStyle(el)
  return Object.fromEntries(ps.map((p) => [p, c[p]]))
}, ps)
const toolbarBtn = (icon) => page.locator('.toolbar-btn', { has: page.locator(icon) })
const footerBtn = (title) => page.locator(`.app-footer-btn[data-title="${title}"]`)
const openMenu = async (icon) => { await page.locator('.toolbar-menu-btn', { has: page.locator(icon) }).click(); await sleep(350) }
const closeMenu = async (icon) => { await page.locator('.toolbar-menu-btn', { has: page.locator(icon) }).click(); await sleep(300) }
const closeModal = async () => { await page.keyboard.press('Escape'); await sleep(400) }
const openModal = async (icon) => { await toolbarBtn(icon).click(); await page.waitForSelector('.ui-modal', { timeout: 15000 }); await sleep(450) }

async function openSettings() {
  await toolbarBtn('.ri-settings-3-fill').click()
  await page.waitForSelector('.settings-panel-shell', { timeout: 15000 })
  await sleep(500)
}

async function main() {
  console.log('theme attr =', await page.evaluate(() => document.documentElement.getAttribute('data-theme')))
  console.log('bg =', await page.evaluate(() => getComputedStyle(document.body).backgroundColor))

  await capture('01-welcome', { wait: 400 })

  // 新建文档并输入内容
  await page.keyboard.press('Control+n')
  await sleep(1200)
  const editor = page.locator('.lzeditor-editor-shell .ProseMirror').first()
  await editor.click()
  await sleep(200)
  const lines = [
    '# 深色模式审查标题',
    '',
    '这是正文内容，用于检查文字与背景对比度。包含 **加粗**、*斜体* 和 `行内代码`。',
    '',
    '## 二级标题',
    '',
    '> 引用块内容',
    '',
    '- 列表项一',
    '- 列表项二',
    '',
    '| 列一 | 列二 |',
    '| --- | --- |',
    '| 单元格 | 单元格 |',
    '',
    '```js',
    'const a = 1',
    '```',
    '',
    '结尾段落。',
  ]
  for (const line of lines) {
    await page.keyboard.type(line)
    await page.keyboard.press('Enter')
  }
  await sleep(1200)
  await capture('02-editor', { wait: 600 })

  // 顶栏菜单
  await openMenu('.ri-text-wrap')
  await capture('03-menu-format')
  await closeMenu('.ri-text-wrap')
  await openMenu('.ri-add-circle-line')
  await capture('04-menu-insert')
  await closeMenu('.ri-add-circle-line')
  await openMenu('.ri-table-2')
  await capture('05-menu-table')
  await closeMenu('.ri-table-2')

  // 设置中心
  await openSettings()
  await capture('06-settings-theme')
  for (const name of ['模型管理', '个性设置', '关于']) {
    await page.locator('.settings-nav-row', { hasText: name }).click()
    await sleep(500)
    await capture(`07-settings-${name}`)
  }
  await page.locator('.settings-nav-row', { hasText: '个性设置' }).click()
  await sleep(400)
  for (const name of ['编辑设置', '排版设置', '符号拼写', '应用行为', '快捷键设置']) {
    await page.locator('.settings-subtab', { hasText: name }).click()
    await sleep(450)
    await capture(`08-settings-sub-${name}`)
  }
  await page.locator('.ui-modal-close').click()
  await sleep(500)

  // 侧边栏（rail）布局：深色下左侧导航的图标/标签/版本条
  await openSettings()
  await page.locator('.settings-nav-row', { hasText: '主题设置' }).click(); await sleep(500)
  await page.locator('.layout-card', { hasText: '侧边栏模式' }).click(); await sleep(900)
  await page.locator('.ui-modal-close').click(); await sleep(600)
  await capture('08b-rail-layout')
  await page.locator('.rail-btn', { has: page.locator('.ri-settings-3-fill') }).click()
  await page.waitForSelector('.settings-panel-shell', { timeout: 10000 }); await sleep(500)
  await page.locator('.settings-nav-row', { hasText: '主题设置' }).click(); await sleep(500)
  await page.locator('.layout-card', { hasText: '顶栏模式' }).click(); await sleep(900)
  await page.locator('.ui-modal-close').click(); await sleep(600)

  // 侧栏：文档库 / 大纲 / 预览 / 样式 / 历史 / 查找
  await toolbarBtn('.ri-archive-2-line').click(); await sleep(700)
  await capture('09-library')
  await page.locator('.sidebar-library .sidebar-close-btn').click(); await sleep(500)

  await footerBtn('大纲').click(); await sleep(700)
  await capture('10-outline')
  await footerBtn('大纲').click(); await sleep(500)

  await footerBtn('即时预览').click(); await sleep(900)
  await capture('11-preview-sidebar')
  await footerBtn('即时预览').click(); await sleep(500)

  await footerBtn('样式预览').click(); await sleep(1100)
  await capture('12-style-panel')
  await page.locator('.device-preview-bar .style-action-btn', { hasText: '显示' }).click(); await sleep(600)
  await capture('12b-style-cards')
  await footerBtn('样式预览').click(); await sleep(700)

  await page.keyboard.press('Control+s'); await sleep(1600)
  await toolbarBtn('.ri-history-fill').click(); await sleep(1300)
  await capture('13-history')
  await toolbarBtn('.ri-history-fill').click(); await sleep(700)

  await toolbarBtn('.ri-search-line').click(); await sleep(700)
  if ((await page.locator('.search-panel-bar').count()) === 0) { await toolbarBtn('.ri-search-line').click(); await sleep(700) }
  await page.locator('.search-panel-bar input').first().fill('深色')
  await sleep(300)
  await page.locator('.search-btn--primary').click(); await sleep(600)
  await capture('14-search')
  await page.locator('.search-panel-close').click(); await sleep(500)

  // 插入弹框
  await openModal('.ri-link')
  await capture('15-dialog-link')
  await closeModal()
  await openModal('.ri-image-line')
  await capture('16-dialog-image')
  await closeModal()

  await openMenu('.ri-add-circle-line')
  await page.locator('.toolbar-submenu-item', { hasText: '代码块' }).click()
  await page.waitForSelector('.ui-modal textarea', { timeout: 10000 }); await sleep(450)
  await capture('17-dialog-code')
  await closeModal()

  await openMenu('.ri-add-circle-line')
  await page.locator('.toolbar-submenu-item', { hasText: '数学公式' }).click()
  await page.waitForSelector('.ui-modal input', { timeout: 10000 }); await sleep(450)
  await capture('18-dialog-formula')
  await closeModal()

  await openMenu('.ri-add-circle-line')
  await page.locator('.toolbar-submenu-item', { hasText: '表情' }).click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.ui-modal'); return !!el && el.textContent.includes('表情符号')
  }, undefined, { timeout: 25000 }); await sleep(600)
  await capture('19-dialog-emoji')
  await closeModal()

  await openMenu('.ri-add-circle-line')
  await page.locator('.toolbar-submenu-item', { hasText: '图表' }).click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.ui-modal'); return !!el && el.textContent.includes('插入图表')
  }, undefined, { timeout: 25000 }); await sleep(800)
  await capture('20-dialog-chart')
  await closeModal()

  await openMenu('.ri-table-2')
  await page.locator('.toolbar-submenu-item', { hasText: '插入表格' }).click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.ui-modal'); return !!el && el.textContent.includes('插入表格')
  }, undefined, { timeout: 15000 }); await sleep(500)
  await capture('21-dialog-table')
  await closeModal()

  await toolbarBtn('.ri-download-2-line').click()
  await page.waitForSelector('.ui-modal', { timeout: 15000 }); await sleep(600)
  await capture('22-dialog-export')
  await closeModal()

  // AI 面板
  await page.locator('.toolbar-btn[aria-label="AI 助手"], .rail-btn[aria-label="AI 助手"]').first().click().catch(() => {})
  await sleep(900)
  await capture('23-ai-panel')
  await page.locator('.toolbar-btn[aria-label="AI 助手"], .rail-btn[aria-label="AI 助手"]').first().click().catch(() => {})
  await sleep(500)

  // 阅读模式 / 代码模式 / 预览模式
  await openMenu('.ri-eye-2-fill')
  await page.locator('.toolbar-submenu-item', { hasText: '阅读模式' }).click()
  await sleep(1200)
  await capture('24-read-mode')
  // 阅读模式没有顶栏模式菜单，退出用阅读工具栏里的「编辑模式」按钮
  await page.locator('.read-mode-exit-btn').click()
  await sleep(1000)

  await openMenu('.ri-eye-2-fill')
  await page.locator('.toolbar-submenu-item', { hasText: '代码模式' }).click()
  await sleep(1000)
  await capture('25-code-mode')
  await openMenu('.ri-eye-2-fill')
  await page.locator('.toolbar-submenu-item', { hasText: '编辑模式' }).click()
  await sleep(1000)

  await openMenu('.ri-eye-2-fill')
  await page.locator('.toolbar-submenu-item', { hasText: '预览模式' }).click()
  await sleep(1200)
  await capture('26-preview-mode')
}

try {
  await main()
} catch (e) {
  console.error('AUDIT ERROR', e)
  try { await page.screenshot({ path: path.join(OUT, 'error.png') }) } catch {}
}

writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
console.log(`\n报告：${OUT}/report.json`)
await browser.close()
server.kill()

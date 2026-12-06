/**
 * 上线前全量界面/功能回归（真实浏览器）。
 *
 * 目标：把顶栏、页脚、左侧 rail、面板、菜单、弹框、导出格式、行号等
 * 用户可见元素逐项驱动一遍，确认「点得动、看得见、落得盘、导得出」。
 * 与已有 e2e（设置中心样式 / Milkdown 命令 / CM6 输入辅助）互补，
 * 这里重点覆盖此前没有真实浏览器断言的入口与最近修复：
 *  - 无文档时导出/页脚按钮「只锁点击不置灰」
 *  - 大纲 / 即时预览 / 样式预览 三个页脚入口
 *  - 文档库 / 历史 / 查找 / 插入弹框 / 8 种导出格式真实下载
 *  - 新建文档行号间距（空段落占位不再导致整页均分）
 *
 * 跑法：npm run test:e2e（需先 build，且系统有 Chrome；没有则跳过）
 */

import { strict as assert } from 'node:assert'
import { test, before, after } from 'node:test'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PORT = Number(process.env.E2E_PORT || 0)

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean)
const chromePath = CHROME_CANDIDATES.find((p) => existsSync(p))

let server: ReturnType<typeof spawn> | null = null
let browser: any = null
let page: any = null
let port = 0

const freePort = () => new Promise<number>((resolve) => {
  const s = createServer()
  s.listen(0, '127.0.0.1', () => {
    const p = (s.address() as any).port
    s.close(() => resolve(p))
  })
})

async function waitReady(url: string, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try { if ((await fetch(url)).ok) return } catch { /* 还没起来 */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`预览服务器 ${url} 未就绪`)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

before(async () => {
  if (!chromePath) {
    console.log('UI surface E2E 跳过：未找到 Chrome（可设 CHROME_PATH 指定）')
    return
  }
  if (!existsSync(path.join(ROOT, 'dist/index.html'))) {
    throw new Error('dist 不存在：请先跑 npm run build')
  }
  port = PORT || await freePort()
  server = spawn('npx', ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
    cwd: ROOT, stdio: 'ignore',
  })
  await waitReady(`http://127.0.0.1:${port}/`)
  browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--no-sandbox', '--disable-gpu'] })
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  page.on('pageerror', (err: Error) => console.log('PAGEERROR:', err.message))
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle', timeout: 40000 })
  await sleep(900)
})

after(async () => {
  if (browser) await browser.close()
  if (server) server.kill()
})

// ── 通用辅助 ────────────────────────────────────────────────────────────────

function check(t: any, name: string, cond: boolean, detail = '') {
  t.diagnostic(`${cond ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`)
  assert.ok(cond, `${name}${detail ? ' — ' + detail : ''}`)
}

const styleOf = (locator: any, props: string[]) => locator.evaluate(
  (el: HTMLElement, ps: string[]) => {
    const c = getComputedStyle(el)
    return Object.fromEntries(ps.map((p) => [p, c[p as any]]))
  }, props,
)

const toolbarBtn = (icon: string) => page.locator('.toolbar-btn', { has: page.locator(icon) })
const footerBtn = (title: string) => page.locator(`.app-footer-btn[data-title="${title}"]`)
const openMenu = async (icon: string) => {
  await page.locator('.toolbar-menu-btn', { has: page.locator(icon) }).click()
  await sleep(300)
}
const closeMenu = async (icon: string) => {
  await page.locator('.toolbar-menu-btn', { has: page.locator(icon) }).click()
  await sleep(250)
}
const menuLabels = () => page.locator('.toolbar-submenu-item').allInnerTexts()

async function openModal(icon: string, timeout = 15000) {
  await toolbarBtn(icon).click()
  await page.waitForSelector('.ui-modal', { timeout })
  await sleep(350)
}

async function closeModal() {
  await page.keyboard.press('Escape')
  await sleep(350)
}

async function openExportDialog() {
  await toolbarBtn('.ri-download-2-line').click()
  await page.waitForSelector('.ui-modal', { timeout: 10000 })
  await sleep(400)
}

async function enterCodeMode() {
  if ((await page.locator('.cm-editor').count()) > 0) return
  await page.keyboard.press('Escape'); await sleep(300)
  await openMenu('.ri-eye-2-fill')
  const codeItem = page.locator('.toolbar-submenu-item', { hasText: '代码模式' })
  if (await codeItem.count()) await codeItem.first().click()
  await sleep(700)
}

async function enterEditMode() {
  if ((await page.locator('.cm-editor').count()) > 0) {
    await page.keyboard.press('Escape'); await sleep(300)
    await openMenu('.ri-eye-2-fill')
    const editItem = page.locator('.toolbar-submenu-item', { hasText: '编辑模式' })
    if (await editItem.count()) await editItem.first().click()
    await sleep(900)
  }
}

// ── 1. 欢迎页 + 无文档禁用态 ─────────────────────────────────────────────────

test('上线前：欢迎页与无文档禁用态（只锁点击不置灰）', async (t) => {
  if (!chromePath || !page) { t.skip('未找到 Chrome'); return }

  check(t, '首次启动显示欢迎页', (await page.locator('.welcome-screen').count()) === 1)
  check(t, '欢迎页标题', /欢迎使用/.test(await page.locator('.welcome-title').innerText()))
  const welcomeLogo = await styleOf(page.locator('.welcome-icon-logo'), ['width', 'height'])
  check(t, '首页 logo 放大到 128px 宽', welcomeLogo.width === '128px', `w=${welcomeLogo.width}, h=${welcomeLogo.height}`)

  // 页脚三个入口：无文档时锁点击但不置灰（不做 disabled 灰化）
  for (const title of ['大纲', '即时预览', '样式预览']) {
    const b = footerBtn(title)
    const st = await styleOf(b, ['opacity'])
    check(t, `页脚「${title}」无文档时不置灰`, st.opacity === '1', `opacity=${st.opacity}`)
    await b.evaluate((el: HTMLElement) => el.click()); await sleep(200)
  }
  check(t, '无文档点页脚大纲：面板不打开', (await page.locator('.sidebar-outline').count()) === 0)
  check(t, '无文档点页脚预览：面板不打开', (await page.locator('.sidebar-preview').count()) === 0)
  check(t, '无文档点页脚样式：不进排版', (await page.locator('.style-main-panel').count()) === 0)

  // 顶栏导出同样锁点击不置灰
  const exportBtn = toolbarBtn('.ri-download-2-line')
  const exportSt = await styleOf(exportBtn, ['opacity'])
  check(t, '顶栏导出无文档时不置灰', exportSt.opacity === '1', `opacity=${exportSt.opacity}`)
  await exportBtn.evaluate((el: HTMLElement) => el.click())
  await sleep(400)
  check(t, '无文档点顶栏导出：弹框不打开', (await page.locator('.ui-modal-overlay').count()) === 0)
})

// ── 2. 顶栏/页脚/菜单/设置导航元素完整性 ─────────────────────────────────────

test('上线前：顶栏/页脚/菜单/设置导航元素完整性', async (t) => {
  if (!chromePath || !page) { t.skip('未找到 Chrome'); return }

  await page.keyboard.press('Control+n')
  await sleep(1000)
  check(t, 'Ctrl+N 新建文档：Milkdown 编辑器挂载', (await page.locator('.lzeditor-editor-shell .ProseMirror').count()) > 0)

  // 顶栏按钮齐全
  const labels = (await page.locator('.toolbar-label').allInnerTexts()).map((s) => s.trim())
  const expected = ['文档库', '新建', '大纲', '查找', '粗体', '斜体', '删除线', '格式', '图片', '链接', '表格', '插入', '角标', 'AI', '模式', '历史', '导出', '设置']
  for (const name of expected) check(t, `顶栏按钮「${name}」存在`, labels.includes(name), labels.join(' / '))

  // 页脚三入口齐全且可用
  check(t, '页脚入口数量 = 3', (await page.locator('.app-footer-btn').count()) === 3)
  for (const title of ['大纲', '即时预览', '样式预览']) {
    const b = footerBtn(title)
    check(t, `页脚「${title}」有文档时可用`, (await b.getAttribute('disabled')) === null)
    check(t, `页脚「${title}」可用态光标 pointer`, (await styleOf(b, ['cursor'])).cursor === 'pointer')
  }

  // 页脚入口真实生效
  await footerBtn('大纲').click(); await sleep(500)
  check(t, '页脚大纲：侧栏打开', (await page.locator('.sidebar-outline').count()) === 1)
  await footerBtn('大纲').click(); await sleep(400)
  check(t, '页脚大纲：再次点击关闭', (await page.locator('.sidebar-outline').count()) === 0)

  if ((await page.locator('.sidebar-preview').count()) > 0) { await footerBtn('即时预览').click(); await sleep(500) }
  await footerBtn('即时预览').click(); await sleep(700)
  check(t, '页脚即时预览：预览面板打开', (await page.locator('.sidebar-preview').count()) === 1)
  check(t, '页脚即时预览：渲染容器存在', (await page.locator('.sidebar-preview .preview-doc').count()) === 1)
  await footerBtn('即时预览').click(); await sleep(400)
  check(t, '页脚即时预览：再次点击关闭', (await page.locator('.sidebar-preview').count()) === 0)

  await footerBtn('样式预览').click(); await sleep(700)
  check(t, '页脚样式预览：样式面板打开', (await page.locator('.style-main-panel').count()) === 1)
  await footerBtn('样式预览').click(); await sleep(600)
  check(t, '页脚样式预览：再次点击回到编辑', (await page.locator('.style-main-panel').count()) === 0)

  // 菜单项齐全
  await openMenu('.ri-file-add-line')
  const newItems = await menuLabels()
  for (const name of ['新建文档', '打开文件夹…']) check(t, `新建菜单「${name}」`, newItems.some((s) => s.includes(name)), newItems.join(' / '))
  await closeMenu('.ri-file-add-line')

  await openMenu('.ri-text-wrap')
  const fmtItems = await menuLabels()
  for (const name of ['标题 1', '标题 2', '标题 3', '标题 4', '标题 5', '清除格式', '链接', '图片', '有序列表', '无序列表', '任务列表'])
    check(t, `格式菜单「${name}」`, fmtItems.some((s) => s.includes(name)), fmtItems.join(' / '))
  await closeMenu('.ri-text-wrap')

  await openMenu('.ri-table-2')
  const tableItems = await menuLabels()
  for (const name of ['插入表格', '左侧插入列', '右侧插入列', '下方插入行', '删除列', '删除行', '切换标题行', '删除表格'])
    check(t, `表格菜单「${name}」`, tableItems.some((s) => s.includes(name)), tableItems.join(' / '))
  await closeMenu('.ri-table-2')

  await openMenu('.ri-add-circle-line')
  const insertItems = await menuLabels()
  for (const name of ['引言', '引用', '表情', '代码块', '数学公式', '图表', '目录', '脚注', '分割线'])
    check(t, `插入菜单「${name}」`, insertItems.some((s) => s.includes(name)), insertItems.join(' / '))
  await closeMenu('.ri-add-circle-line')

  await openMenu('.ri-superscript')
  const supSub = await menuLabels()
  for (const name of ['上标', '下标']) check(t, `角标菜单「${name}」`, supSub.some((s) => s.includes(name)), supSub.join(' / '))
  await closeMenu('.ri-superscript')

  await openMenu('.ri-eye-2-fill')
  const modeItems = await menuLabels()
  for (const name of ['预览模式', '代码模式', '排版模式', '阅读模式'])
    check(t, `模式菜单「${name}」`, modeItems.some((s) => s.includes(name)), modeItems.join(' / '))
  await closeMenu('.ri-eye-2-fill')

  // 设置导航所有分组/子页都能打开
  await openModal('.ri-settings-3-fill')
  check(t, '设置中心打开', (await page.locator('.settings-panel-shell').count()) === 1)
  for (const name of ['主题设置', '模型管理', '个性设置', '关于']) {
    await page.locator('.settings-nav-row', { hasText: name }).click()
    await sleep(350)
    check(t, `设置分组「${name}」可打开`, (await page.locator('.settings-panel-shell').count()) === 1)
  }
  // 关于页徽标：去掉背景色，logo 放大
  const badge = await styleOf(page.locator('.about-badge'), ['backgroundColor'])
  const badgeImg = await styleOf(page.locator('.about-badge img'), ['width'])
  check(t, '关于页徽标背景已去除', badge.backgroundColor === 'rgba(0, 0, 0, 0)', badge.backgroundColor)
  check(t, '关于页 logo 完整显示（118px 宽）', badgeImg.width === '118px', badgeImg.width)
  await page.locator('.settings-nav-row', { hasText: '个性设置' }).click()
  await sleep(300)
  for (const name of ['编辑设置', '排版设置', '符号拼写', '应用行为', '快捷键设置']) {
    await page.locator('.settings-subtab', { hasText: name }).click()
    await sleep(350)
    check(t, `设置子页「${name}」可打开`, (await page.locator('.settings-panel-shell').count()) === 1)
  }

  // 左侧 rail 布局：元素完整 + 导出入口可用态
  await page.locator('.settings-nav-row', { hasText: '主题设置' }).click()
  await sleep(400)
  await page.locator('.layout-card', { hasText: '侧边栏模式' }).click()
  await sleep(800)
  check(t, '切换侧边栏布局：rail 出现', (await page.locator('.rail-nav').count()) === 1)
  const railLabels = (await page.locator('.rail-label').allInnerTexts()).map((s) => s.trim())
  for (const name of ['文档库', '新建', '大纲', '查找', '格式', '图片', '链接', '表格', '插入', 'AI', '模式', '历史', '导出', '设置'])
    check(t, `rail 按钮「${name}」存在`, railLabels.includes(name), railLabels.join(' / '))
  const railExport = page.locator('.rail-btn', { has: page.locator('.ri-download-2-line') })
  check(t, 'rail 导出有文档时可用', (await railExport.getAttribute('disabled')) === null)
  check(t, 'rail 导出可用态不置灰', (await styleOf(railExport, ['opacity'])).opacity === '1')

  // 在符号拼写里打开行号，供最后一个用例验证
  await page.locator('.settings-nav-row', { hasText: '个性设置' }).click()
  await sleep(300)
  await page.locator('.settings-subtab', { hasText: '符号拼写' }).click()
  await sleep(400)
  const rowSwitch = (text: string) => page.locator('.settings-panel-shell').locator(`text="${text}"`)
    .locator('xpath=ancestor::*[.//button[@role="switch"]][1]').locator('button[role="switch"]')
  const lnSwitch = rowSwitch('显示行号')
  if ((await lnSwitch.getAttribute('aria-checked')) !== 'true') await lnSwitch.click()
  await sleep(400)
  const ls = JSON.parse((await page.evaluate(() => localStorage.getItem('lzeditor-settings'))) || 'null')
  check(t, '符号拼写：显示行号开关落盘', ls && ls.showLineNumbers === true, `showLineNumbers=${ls && ls.showLineNumbers}`)
  await page.locator('.ui-modal-close').click()
  await sleep(450)
  check(t, '设置中心关闭', (await page.locator('.settings-panel-shell').count()) === 0)

  // rail 入口真实生效（大纲）
  await page.locator('.rail-btn', { has: page.locator('.ri-list-unordered') }).click()
  await sleep(600)
  check(t, 'rail 大纲：侧栏打开', (await page.locator('.sidebar-outline').count()) === 1)
  await page.locator('.rail-btn', { has: page.locator('.ri-list-unordered') }).click()
  await sleep(500)
  check(t, 'rail 大纲：再次点击关闭', (await page.locator('.sidebar-outline').count()) === 0)

  // 恢复顶栏布局，后续用例按顶栏操作
  await page.locator('.rail-btn', { has: page.locator('.ri-settings-3-fill') }).click()
  await page.waitForSelector('.settings-panel-shell', { timeout: 8000 })
  await sleep(350)
  await page.locator('.settings-nav-row', { hasText: '主题设置' }).click()
  await sleep(400)
  await page.locator('.layout-card', { hasText: '顶栏模式' }).click()
  await sleep(800)
  await page.locator('.ui-modal-close').click()
  await sleep(500)
  check(t, '恢复顶栏布局', (await page.locator('.navtop.toolbar').count()) === 1)
})

// ── 3. 大纲 / 预览 / 样式 / 历史 / 文档库 / 查找 ────────────────────────────

test('上线前：大纲/预览/样式/历史/文档库/查找功能', async (t) => {
  if (!chromePath || !page) { t.skip('未找到 Chrome'); return }

  await page.keyboard.press('Control+n')
  await sleep(900)
  await enterCodeMode()
  const content = page.locator('.cm-editor .cm-content').first()
  await content.click()
  await sleep(200)
  for (const line of ['# 第一章', '', '正文内容', '', '## 第二节', '', '更多内容']) {
    await page.keyboard.type(line)
    await page.keyboard.press('Enter')
  }
  await sleep(800)

  // 大纲：标题解析 + 层级过滤 + 点击跳转
  await footerBtn('大纲').click(); await sleep(600)
  check(t, '大纲侧栏打开', (await page.locator('.sidebar-outline').count()) === 1)
  const outlineText = await page.locator('.outline-jump-btn').allInnerTexts()
  check(t, '大纲解析出 H1/H2', outlineText.some((s) => s.includes('第一章')) && outlineText.some((s) => s.includes('第二节')), outlineText.join(' / '))
  await page.locator('.outline-depth-btn', { hasText: '1' }).click()
  await sleep(400)
  const badges = await page.locator('.outline-badge').allInnerTexts()
  check(t, '大纲层级过滤：只显示 H1', badges.length > 0 && badges.every((b) => b.trim() === 'H1'), badges.join(' / '))
  await page.locator('.outline-depth-btn', { hasText: '全部' }).click()
  await sleep(400)
  await page.locator('.outline-jump-btn', { hasText: '第二节' }).click()
  await sleep(500)
  check(t, '大纲点击跳转：当前项高亮切换',
    (await page.locator('.outline-jump-btn.current').innerText()).includes('第二节'))
  await footerBtn('大纲').click(); await sleep(400)

  // 即时预览：真实渲染 markdown
  await footerBtn('即时预览').click(); await sleep(900)
  const previewText = await page.locator('.sidebar-preview .preview-doc').innerText()
  check(t, '即时预览渲染标题与正文', previewText.includes('第一章') && previewText.includes('正文内容'), previewText.slice(0, 80))
  check(t, '即时预览有滚动容器', (await page.locator('.sidebar-preview .sidebar-scroll').count()) === 1)
  await footerBtn('即时预览').click(); await sleep(400)

  // 样式预览：排版渲染 + 样式菜单 + 导出样式入口
  await footerBtn('样式预览').click(); await sleep(1000)
  check(t, '样式预览面板打开', (await page.locator('.style-main-panel').count()) === 1)
  const styleText = await page.locator('.style-read-acks').innerText()
  check(t, '样式预览渲染文档内容', styleText.includes('第一章'), styleText.slice(0, 80))
  check(t, '文档样式卡存在', (await page.locator('.style-card').count()) >= 1)
  check(t, '当前样式有激活项', (await page.locator('.style-card.active').count()) === 1)
  await page.locator('.style-action-btn', { has: page.locator('.ri-download-2-line') }).click()
  await page.waitForSelector('.ui-modal', { timeout: 8000 })
  await sleep(350)
  check(t, '样式预览导出入口：打开导出弹框', (await page.locator('.ui-modal').count()) > 0)
  await closeModal()
  await footerBtn('样式预览').click(); await sleep(700)
  check(t, '退出样式预览', (await page.locator('.style-main-panel').count()) === 0)

  // 历史：保存一版后打开历史面板
  await page.keyboard.press('Control+s')
  await sleep(1500)
  await toolbarBtn('.ri-history-fill').click()
  await sleep(1200)
  check(t, '历史面板打开', (await page.locator('.history-main-panel').count()) === 1)
  const bars = await page.locator('.history-bar').count()
  check(t, '历史时间线有版本', bars > 0, `bars=${bars}`)
  await toolbarBtn('.ri-history-fill').click(); await sleep(800)

  // 文档库
  await toolbarBtn('.ri-archive-2-line').click(); await sleep(600)
  check(t, '文档库侧栏打开', (await page.locator('.sidebar-library').count()) === 1)
  check(t, '文档库有 Markdown 分区', (await page.locator('.library-docs-section').count()) === 1)
  check(t, '文档库搜索框存在', (await page.locator('.library-search-input').count()) === 1)
  await page.locator('.sidebar-library .sidebar-close-btn').click(); await sleep(500)
  check(t, '文档库关闭', (await page.locator('.sidebar-library').count()) === 0)

  // 查找
  await toolbarBtn('.ri-search-line').click(); await sleep(600)
  if ((await page.locator('.search-panel-bar').count()) === 0) {
    // 若此前已打开（点击变成关闭），再点一次打开
    await toolbarBtn('.ri-search-line').click(); await sleep(600)
  }
  check(t, '查找面板打开', (await page.locator('.search-panel-bar').count()) >= 1)
  await page.locator('.search-panel-bar input').first().fill('第一章')
  await sleep(300)
  await page.locator('.search-btn--primary').click()
  await sleep(500)
  const searchCount = await page.locator('.search-result-count').innerText()
  check(t, '查找命中内容', /找到 \d+ 个结果/.test(searchCount), searchCount)
  await page.locator('.search-panel-close').click(); await sleep(500)
  check(t, '查找面板关闭', (await page.locator('.search-panel-bar').count()) === 0)
})

// ── 4. 插入弹框：图片/链接/代码/公式/表情/图表/表格 ──────────────────────────

test('上线前：插入弹框全部可打开并生效', async (t) => {
  if (!chromePath || !page) { t.skip('未找到 Chrome'); return }

  await enterCodeMode()
  const cmText = async () => (await page.locator('.cm-editor .cm-content').first().innerText()) || ''

  // 链接
  await openModal('.ri-link')
  check(t, '链接弹框打开', (await page.locator('.ui-modal').innerText()).includes('插入链接'))
  const linkInputs = page.locator('.ui-modal input')
  await linkInputs.nth(0).fill('LZ链接')
  await linkInputs.nth(1).fill('https://example.com/lz')
  await page.locator('.ui-modal').getByRole('button', { name: '插入链接', exact: true }).click()
  await sleep(600)
  check(t, '链接插入生效', (await cmText()).includes('LZ链接') && (await cmText()).includes('example.com/lz'), (await cmText()).slice(0, 120))

  // 代码块
  await openMenu('.ri-add-circle-line')
  await page.locator('.toolbar-submenu-item', { hasText: '代码块' }).click()
  await page.waitForSelector('.ui-modal textarea', { timeout: 8000 })
  await sleep(350)
  await page.locator('.ui-modal textarea').fill('console.log("lz")')
  await page.locator('.ui-modal').getByRole('button', { name: '插入代码块', exact: true }).click()
  await sleep(700)
  check(t, '代码块插入生效', (await cmText()).includes('```') && (await cmText()).includes('console.log'), (await cmText()).slice(-120))

  // 数学公式
  await openMenu('.ri-add-circle-line')
  await page.locator('.toolbar-submenu-item', { hasText: '数学公式' }).click()
  await page.waitForSelector('.ui-modal input', { timeout: 8000 })
  await sleep(350)
  await page.locator('.ui-modal input').first().fill('E = mc^2')
  await page.locator('.ui-modal').getByRole('button', { name: '插入公式', exact: true }).click()
  await sleep(700)
  check(t, '公式插入生效', (await cmText()).includes('E = mc^2'), (await cmText()).slice(-80))

  // 图片弹框
  await openModal('.ri-image-line')
  check(t, '图片弹框打开', (await page.locator('.ui-modal').innerText()).includes('插入图片'))
  await closeModal()

  // 表情（懒加载）
  await openMenu('.ri-add-circle-line')
  await page.locator('.toolbar-submenu-item', { hasText: '表情' }).click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.ui-modal')
    return !!el && el.textContent.includes('表情符号')
  }, undefined, { timeout: 20000 })
  await sleep(300)
  check(t, '表情弹框打开', (await page.locator('.ui-modal').count()) > 0)
  await closeModal()

  // 图表（懒加载 + echarts）
  await openMenu('.ri-add-circle-line')
  await page.locator('.toolbar-submenu-item', { hasText: '图表' }).click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.ui-modal')
    return !!el && el.textContent.includes('插入图表')
  }, undefined, { timeout: 20000 })
  await sleep(400)
  check(t, '图表弹框打开', (await page.locator('.ui-modal').count()) > 0)
  await closeModal()

  // 表格：真实插入
  await openMenu('.ri-table-2')
  await page.locator('.toolbar-submenu-item', { hasText: '插入表格' }).click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.ui-modal')
    return !!el && el.textContent.includes('插入表格')
  }, undefined, { timeout: 10000 })
  await sleep(350)
  await page.locator('.ui-modal').getByRole('button', { name: '插入表格', exact: true }).click()
  await sleep(800)
  check(t, '表格插入生效', (await cmText()).includes('|'), (await cmText()).slice(-120))
})

// ── 5. 导出：8 种格式真实下载 ────────────────────────────────────────────────

test('上线前：8 种导出格式真实下载', async (t) => {
  if (!chromePath || !page) { t.skip('未找到 Chrome'); return }

  await openExportDialog()
  const chips = await page.locator('.ud-chip-label').allInnerTexts()
  const formats = ['PDF', 'DOCX', 'HTML', 'EPUB', 'MD', 'PNG', 'SVG', 'XLSX']
  for (const name of formats) check(t, `导出格式「${name}」存在`, chips.includes(name), chips.join(' / '))
  await closeModal()

  for (const name of formats) {
    const id = name.toLowerCase()
    await openExportDialog()
    await page.locator('.ud-chip', { has: page.locator('.ud-chip-label', { hasText: name }) }).first().click()
    await sleep(300)
    const footerText = await page.locator('.ui-modal .ud-btn--primary').innerText()
    check(t, `导出弹框按钮跟随「${name}」`, footerText.includes(name), footerText)
    await page.locator('.ui-modal input').first().fill(`e2e-${id}`)
    const downloadPromise = page.waitForEvent('download', { timeout: 120000 })
    await page.locator('.ui-modal .ud-btn--primary').click()
    let download: any = null
    try {
      download = await downloadPromise
    } catch (e) {
      check(t, `${name} 导出下载事件`, false, String(e))
      await closeModal()
      continue
    }
    const filename = download.suggestedFilename()
    check(t, `${name} 导出文件下载`, filename === `e2e-${id}.${id}`, filename)
    await sleep(600)
    check(t, `${name} 导出后弹框关闭`, (await page.locator('.ui-modal-overlay').count()) === 0)
  }
})

// ── 6. 新建文档行号间距回归 ──────────────────────────────────────────────────

test('上线前：新建文档行号间距不再异常', async (t) => {
  if (!chromePath || !page) { t.skip('未找到 Chrome'); return }

  await enterEditMode()
  await page.keyboard.press('Control+n')
  await sleep(1000)
  const editor = page.locator('.lzeditor-editor-shell .ProseMirror')
  await editor.click()
  await sleep(200)
  await page.keyboard.type('第一段')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('第二段')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('第三段')
  await sleep(1400)

  check(t, '行号栏存在', (await page.locator('.milkdown-line-gutter').count()) === 1)
  const nums = await page.locator('.milkdown-line-num').count()
  check(t, '行号数量覆盖全部源码行', nums >= 5, `nums=${nums}`)

  const geo = await page.evaluate(() => {
    const nums = Array.from(document.querySelectorAll<HTMLElement>('.milkdown-line-num'))
      .map((el) => ({ n: el.textContent || '', top: el.getBoundingClientRect().top }))
      .filter((x) => Number.isFinite(x.top))
      .sort((a, b) => a.top - b.top)
    const firstPara = document.querySelector('.lzeditor-editor-shell .ProseMirror p')?.getBoundingClientRect().top ?? null
    return { nums, firstPara }
  })
  const tops = geo.nums.map((x) => x.top)
  let maxGap = 0
  for (let i = 1; i < tops.length; i++) maxGap = Math.max(maxGap, tops[i] - tops[i - 1])
  check(t, '行号间距正常（不再整页均分）', maxGap < 80, `maxGap=${maxGap.toFixed(1)}px`)
  check(t, '首行行号贴住正文首段',
    geo.firstPara !== null && Math.abs(tops[0] - geo.firstPara) < 24,
    `line1=${tops[0]?.toFixed(1)}, para=${geo.firstPara?.toFixed(1)}`)
})

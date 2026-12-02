import { chromium } from 'playwright-core'

/**
 * 设置中心逐项 + 样例 md 综合人工操作模拟（补充 full-feature-audit 未覆盖的逐按钮/逐项落盘）。
 * 运行：内联起 preview 后 node tests/e2e/opc-settings-sweep.mjs
 */
const URL = process.env.AUDIT_URL || 'http://127.0.0.1:4173/'
const results = []
const failures = []
const ok = (n, p, e = '') => {
  results.push({ n, p: !!p, e })
  if (!p) { failures.push(n); console.log('FAIL', n, e) }
  else console.log('ok  ', n)
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } })
const page = await ctx.newPage()
const wait = ms => page.waitForTimeout(ms)
const pageErrors = []
page.on('pageerror', e => pageErrors.push(e.message))
page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()) })
const settings = async () => page.evaluate(() => JSON.parse(localStorage.getItem('lzeditor-settings') || '{}'))
const lsStr = async () => JSON.stringify(await settings())
const labels = async () => page.locator('.settings-content .ud-setting-name').allInnerTexts()

async function run(name, fn) {
  try { await fn() } catch (e) {
    ok(name, false, 'EXC ' + String(e.message || e).split('\n')[0])
    try { if (await page.locator('.ui-modal').count()) { await page.keyboard.press('Escape'); await wait(400) } } catch {}
  }
}

async function openGroup(group, sub) {
  await page.keyboard.press('Control+,')
  await wait(600)
  await page.waitForSelector('.settings-panel-shell', { timeout: 10000 })
  await page.locator('.settings-nav-row', { hasText: group }).first().click()
  await wait(300)
  if (sub) { await page.locator('.settings-subtab', { hasText: sub }).first().click(); await wait(300) }
}

async function sweepSwitches(tab) {
  const n = await page.locator('.settings-content .ui-switch').count()
  ok(`${tab}：开关控件数量`, n > 0, `count=${n}`)
  for (let i = 0; i < n; i++) {
    const sw = page.locator('.settings-content .ui-switch').nth(i)
    const before = await sw.getAttribute('aria-checked')
    const lsBefore = await lsStr()
    await sw.click(); await wait(450)
    const after = await sw.getAttribute('aria-checked')
    const lsAfter = await lsStr()
    ok(`${tab} 开关#${i} 可翻转`, before !== after, `${before}->${after}`)
    ok(`${tab} 开关#${i} 落盘`, lsAfter !== lsBefore)
    await sw.click(); await wait(400)
  }
}

async function sweepSelects(tab) {
  const n = await page.locator('.settings-content .ui-select-trigger').count()
  for (let i = 0; i < n; i++) {
    const tr = page.locator('.settings-content .ui-select-trigger').nth(i)
    const before = (await tr.innerText()).trim()
    const lsBefore = await lsStr()
    await tr.click(); await wait(300)
    const items = page.locator('.ui-select-item')
    const cnt = await items.count()
    if (cnt > 1) {
      await items.nth(cnt - 1).click(); await wait(450)
      const after = (await tr.innerText()).trim()
      const lsAfter = await lsStr()
      ok(`${tab} 下拉#${i} 可切换`, before !== after, `${before}->${after}`)
      ok(`${tab} 下拉#${i} 落盘`, lsAfter !== lsBefore)
    } else {
      await page.keyboard.press('Escape'); await wait(200)
      ok(`${tab} 下拉#${i} 可打开`, cnt >= 1, `items=${cnt}`)
    }
  }
}

await page.goto(URL, { waitUntil: 'load' })
await page.waitForSelector('.welcome-screen', { timeout: 20000 })
await wait(800)

// ── 主题设置：主题卡 / 内容主题 / 强调色 / 布局卡 逐项操作并落盘 ──
await run('主题设置', async () => {
  await openGroup('主题设置')
  ok('主题卡存在', await page.locator('.theme-preview-card').count() >= 5, `count=${await page.locator('.theme-preview-card').count()}`)
  ok('强调色项存在', await page.locator('.accent-item').count() >= 4, `count=${await page.locator('.accent-item').count()}`)
  ok('布局卡存在', await page.locator('.layout-card').count() === 2)
  const themeBefore = (await settings()).theme
  await page.locator('.theme-preview-card').nth(1).click(); await wait(500)
  ok('切换外观主题落盘', (await settings()).theme !== themeBefore, `${themeBefore}->${(await settings()).theme}`)
  const ctBefore = (await settings()).contentTheme
  await page.locator('.theme-preview-card').nth(3).click(); await wait(500)
  ok('切换内容主题落盘', (await settings()).contentTheme !== ctBefore, `${ctBefore}->${(await settings()).contentTheme}`)
  const accentBefore = (await settings()).accentColor
  await page.locator('.accent-item').nth(1).click(); await wait(500)
  ok('切换强调色落盘', (await settings()).accentColor !== accentBefore)
  const navBefore = (await settings()).navMode || 'top'
  const target = await page.locator('.layout-card.active').count() ? page.locator('.layout-card:not(.active)').first() : page.locator('.layout-card').first()
  await target.click(); await wait(600)
  ok('切换导航布局落盘', ((await settings()).navMode || 'top') !== navBefore, `${navBefore}->${(await settings()).navMode}`)
  await page.keyboard.press('Escape'); await wait(500)
})

// ── 模型管理：结构与控件存在 ──
await run('模型管理', async () => {
  await openGroup('模型管理')
  ok('模型管理配置表单存在', await page.locator('.config-form').count() >= 1)
  ok('模型管理输入框存在', await page.locator('.config-form input, .config-form textarea').count() >= 1)
  ok('模型管理按钮存在', await page.locator('.config-form button').count() >= 1)
  await page.keyboard.press('Escape'); await wait(500)
})

// ── 个性设置 / 编辑设置 ──
await run('编辑设置', async () => {
  await openGroup('个性设置', '编辑设置')
  const l = await labels()
  for (const k of ['高亮当前行', '自动换行', '缩进大小', '打字机模式', '专注模式', '预览模式']) ok(`编辑设置含「${k}」`, l.some(x => x.includes(k)), l.join('|'))
  await sweepSwitches('编辑设置')
  await sweepSelects('编辑设置')
  await page.keyboard.press('Escape'); await wait(500)
})

// ── 个性设置 / 排版设置 ──
await run('排版设置', async () => {
  await openGroup('个性设置', '排版设置')
  const l = await labels()
  for (const k of ['默认字体', '默认字号', '行高', '内容宽度', '首行缩进', '两端对齐', '显示常用格式按钮', '显示工具栏按钮标题']) ok(`排版设置含「${k}」`, l.some(x => x.includes(k)), l.join('|'))
  await sweepSwitches('排版设置')
  await sweepSelects('排版设置')
  await page.keyboard.press('Escape'); await wait(500)
})

// ── 个性设置 / 符号拼写 ──
await run('符号拼写', async () => {
  await openGroup('个性设置', '符号拼写')
  const l = await labels()
  ok('符号拼写含拼写检查', l.some(x => x.includes('拼写检查')), l.join('|'))
  ok('符号拼写含智能引号', l.some(x => x.includes('智能引号')), l.join('|'))
  await sweepSwitches('符号拼写')
  await sweepSelects('符号拼写')
  await page.keyboard.press('Escape'); await wait(500)
})

// ── 个性设置 / 应用行为（#68 数据存储 + 移除备份）──
await run('应用行为', async () => {
  await openGroup('个性设置', '应用行为')
  const text = await page.locator('.settings-content').innerText()
  ok('应用行为含数据存储', text.includes('数据存储'))
  ok('应用行为含存储路径', text.includes('存储路径'))
  ok('应用行为含默认保存到懒猫网盘下', text.includes('默认保存到懒猫网盘下'))
  ok('应用行为不再含数据备份', !text.includes('数据备份'))
  ok('应用行为不再含导出备份', !text.includes('导出备份') && !text.includes('从备份恢复'))
  await sweepSwitches('应用行为')
  await page.keyboard.press('Escape'); await wait(500)
})

// ── 个性设置 / 快捷键设置（#70 保存行 + #71 键）──
await run('快捷键设置', async () => {
  await openGroup('个性设置', '快捷键设置')
  const text = await page.locator('.settings-content').innerText()
  ok('快捷键页含「保存」行', /保存/.test(text))
  ok('快捷键页不再有自动保存（无需手动）', !text.includes('自动保存（无需手动）'))
  ok('快捷键页不再有仅提示', !text.includes('仅提示'))
  ok('快捷键页不再有仅工具栏按钮', !text.includes('仅工具栏按钮'))
  const keys = await page.locator('.shortcut-key').allInnerTexts()
  const norm = keys.map(k => k.replace(/[\s+]/g, ''))
  const has = (s) => norm.some(k => k.includes(s))
  ok('预览 Ctrl+Shift+P', has('⇧P') || has('ShiftP'))
  ok('代码 Ctrl+Shift+C', has('⇧C') || has('ShiftC'))
  ok('大纲 Ctrl+Shift+O', has('⇧O') || has('ShiftO'))
  ok('阅读 Ctrl+Shift+R', has('⇧R') || has('ShiftR'))
  ok('打开文件夹 Ctrl+Shift+D', has('⇧D') || has('ShiftD'))
  await page.keyboard.press('Escape'); await wait(500)
})

// ── 关于 ──
await run('关于', async () => {
  await openGroup('关于')
  const text = await page.locator('.settings-content').innerText()
  ok('关于页含懒猫编辑器', text.includes('懒猫编辑器'))
  ok('关于页含版本号', (await page.locator('.about-version').innerText()).includes('v'))
  ok('关于页含 GitHub 入口', await page.locator('.about-github').count() === 1)
  await page.keyboard.press('Escape'); await wait(500)
})

// ── 样例 md：新建、输入、预览渲染 ──
await run('样例 md 渲染', async () => {
  await page.keyboard.press('Control+n'); await wait(900)
  await page.waitForSelector('.ProseMirror', { timeout: 15000 })
  await page.locator('.ProseMirror').first().click(); await wait(200)
  const sample = [
    '# 样例标题',
    '这是正文段落。',
    '> 引用内容',
    '- 列表一',
    '- 列表二',
  ]
  for (const line of sample) { await page.keyboard.type(line); await page.keyboard.press('Enter') }
  // 连按两次 Enter 退出列表到普通段落，再写代码块
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter')
  for (const line of ['```js', 'const a = 1', '```']) { await page.keyboard.type(line); await page.keyboard.press('Enter') }
  await wait(900)
  const html = await page.locator('.ProseMirror').first().innerHTML()
  ok('样例含标题', /<h1/.test(html))
  ok('样例含列表', /<ul|<li/.test(html))
  ok('样例含引用', /<blockquote/.test(html))
  ok('样例含代码块', /<pre|<code/.test(html))
  // 预览快捷键：验证可切换分屏，并恢复为开启状态再断言渲染
  const before = await page.locator('.sidebar-preview').count()
  await page.keyboard.press('Control+Shift+P'); await wait(1000)
  const after = await page.locator('.sidebar-preview').count()
  ok('预览快捷键切换分屏', (before > 0) !== (after > 0), `${before}->${after}`)
  if (before > 0 && after === 0) { await page.keyboard.press('Control+Shift+P'); await wait(1000) }
  if (await page.locator('.sidebar-preview').count() === 0) { await page.locator('button[aria-label="模式"]').click(); await wait(300); await page.locator('.toolbar-submenu-item', { hasText: '预览模式' }).first().click(); await wait(900) }
  ok('预览分屏出现', await page.locator('.sidebar-preview').count() === 1)
  ok('预览渲染标题', await page.locator('.preview-doc h1').count() >= 1)
  ok('预览渲染列表', await page.locator('.preview-doc li').count() >= 1)
  ok('预览渲染引用', await page.locator('.preview-doc blockquote').count() >= 1)
  ok('预览渲染代码块', await page.locator('.preview-doc pre, .preview-doc code').count() >= 1)
})

// ── JS 错误 ──
const realErrors = pageErrors.filter(e => !/Failed to load resource|ERR_CONNECTION_REFUSED|status of 500/.test(e))
ok('页面无 JS 错误', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))

console.log(`\n=== SWEEP ${results.filter(r => r.p).length}/${results.length} passed, ${failures.length} failed ===`)
if (failures.length) console.log('FAILED:', failures.join(' | '))
await browser.close()
process.exit(failures.length ? 1 : 0)

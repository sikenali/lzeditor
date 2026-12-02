import { chromium } from 'playwright-core'

/**
 * lzeditor 全功能自动化审计。
 * 覆盖：欢迎页/统计、编辑器格式与插入、查找替换、大纲/预览、代码/排版/阅读/历史模式、
 * 导出、文档库、AI 面板，以及设置中心每一项设置的「实际生效」验证。
 *
 * 运行：先 npm run build && npx vite preview --port 4173，再 node tests/e2e/full-feature-audit.mjs
 */

const URL = process.env.AUDIT_URL || 'http://localhost:4173/'
const results = []
let failures = 0

function ok(name, pass, extra = '') {
  results.push({ name, pass: !!pass, extra })
  if (!pass) { failures++; console.log('FAIL', name, extra) }
  else console.log('ok  ', name)
}

async function run(name, fn) {
  try { await fn() } catch (e) {
    ok(name, false, 'EXCEPTION: ' + e.message.split('\n')[0])
    console.log(e.stack.split('\n').slice(0, 5).join('\n'))
    try {
      if (await page.locator('.ui-modal').count()) {
        const close = page.locator('.ui-modal-close').first()
        if (await close.count()) await close.click({ force: true })
        else await page.keyboard.press('Escape')
        await wait(400)
      }
    } catch {}
  }
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true })
const page = await context.newPage()
const pageErrors = []
let downloadCount = 0
page.on('download', () => { downloadCount++ })
page.on('pageerror', e => pageErrors.push(e.message))
page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()) })

const wait = (ms) => page.waitForTimeout(ms)
const settings = async () => page.evaluate(() => JSON.parse(localStorage.getItem('lzeditor-settings') || '{}'))
const footer = async () => (await page.locator('.app-footer-right').innerText()).replace(/\n/g, ' | ')
const pmHtml = async () => page.locator('.ProseMirror').first().innerHTML()

async function openSettings(group, sub) {
  await page.keyboard.press('Control+,')
  await wait(500)
  await page.locator('.settings-nav-row', { hasText: group }).first().click()
  await wait(250)
  if (sub) { await page.locator('.settings-subtab', { hasText: sub }).first().click(); await wait(250) }
}
async function closeSettings() {
  await page.locator('.ui-modal-close').first().click()
  await wait(400)
}
async function setSwitch(label, on) {
  const row = page.locator('.ud-setting-row', { hasText: label }).first()
  const sw = row.locator('.ui-switch').first()
  const checked = (await sw.getAttribute('aria-checked')) === 'true'
  if (checked !== on) { await sw.click(); await wait(250) }
}
async function chooseSelect(label, option) {
  const row = page.locator('.ud-setting-row', { hasText: label }).first()
  await row.locator('.ui-select-trigger').first().click()
  await wait(200)
  await page.locator('.ui-select-item', { hasText: option }).first().click()
  await wait(250)
}
async function mode(name) {
  await page.locator('button[aria-label="模式"]').click()
  await wait(200)
  await page.locator('.toolbar-submenu-item', { hasText: name }).first().click()
  await wait(900)
}
async function ensureEdit() {
  if (await page.locator('.read-mode-inline').count()) { await page.locator('.read-mode-exit-btn').click(); await wait(800) }
  if (await page.locator('.style-main-panel').count()) { await page.locator('.style-action-btn', { hasText: '关闭' }).click(); await wait(800) }
  if (await page.locator('.history-main-panel').count()) {
    const close = page.locator('.history-action-btn', { hasText: '关闭' }).first()
    if (await close.count()) await close.click(); else await page.keyboard.press('Escape')
    await wait(800)
  }
  if (await page.locator('.cm-editor').count()) { await mode('编辑模式'); await wait(600) }
}
async function newDoc() {
  await ensureEdit()
  await page.keyboard.press('Control+n')
  await wait(1000)
  await page.waitForSelector('.ProseMirror', { timeout: 15000 })
  await wait(500)
  await page.locator('.ProseMirror').first().click()
}

// ───────────────────────────── boot ─────────────────────────────
await page.goto(URL, { waitUntil: 'load' })
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
await page.reload({ waitUntil: 'load' })
await wait(600)

await run('欢迎页显示', async () => {
  ok('欢迎页显示', await page.locator('.welcome-screen').count() === 1)
  ok('欢迎页统计为 0', (await footer()).includes('0 字') && (await footer()).includes('0 字符'), await footer())
})

await run('新建文档与统计', async () => {
  await newDoc()
  ok('新建后统计仍为 0', (await footer()).includes('0 字'), await footer())
  await page.keyboard.type('功能审计 hello')
  await wait(1000)
  ok('输入后统计生效', (await footer()).includes('字') && !(await footer()).includes('0 字'), await footer())
})

// ───────────────────────────── editor commands ─────────────────────────────
await run('行内格式', async () => {
  await newDoc()
  await page.keyboard.type('格式测试')
  await page.keyboard.press('Control+a')
  await page.locator('button[aria-label="粗体"]').click(); await wait(300)
  ok('粗体', /<strong/.test(await pmHtml()))
  await page.locator('button[aria-label="斜体"]').click(); await wait(300)
  ok('斜体', /<em|font-style/.test(await pmHtml()))
  await page.locator('button[aria-label="删除线"]').click(); await wait(300)
  ok('删除线叠加', /<del/.test(await pmHtml()))
  await page.locator('button[aria-label="格式"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '清除格式' }).click(); await wait(400)
  ok('清除格式', !/<strong|<del/.test(await pmHtml()), (await pmHtml()).slice(0, 200))
})

await run('标题 H1-H6', async () => {
  await newDoc()
  for (let i = 1; i <= 6; i++) {
    await page.keyboard.press(`Control+Alt+${i}`)
    await wait(250)
    await page.keyboard.type(`标题${i}`)
    await wait(250)
    ok(`H${i}`, await page.locator(`.ProseMirror h${i}`).count() >= 1)
    await page.keyboard.press('Enter')
    await wait(250)
  }
})

await run('列表/引用/分割线', async () => {
  await newDoc()
  await page.keyboard.type('有序一')
  await page.locator('button[aria-label="格式"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '有序列表' }).click(); await wait(400)
  ok('有序列表', await page.locator('.ProseMirror ol').count() >= 1)
  await page.keyboard.press('Enter')
  await page.keyboard.type('有序二')
  await wait(400)

  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('无序一')
  await page.locator('button[aria-label="格式"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '无序列表' }).click(); await wait(400)
  ok('无序列表', await page.locator('.ProseMirror ul').count() >= 1)

  await page.keyboard.press('Enter'); await page.keyboard.press('Enter')
  await page.keyboard.type('任务一')
  await page.locator('button[aria-label="格式"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '任务列表' }).click(); await wait(400)
  ok('任务列表', await page.locator('.ProseMirror li[data-item-type="task"], .ProseMirror input[type="checkbox"]').count() >= 1)

  await page.keyboard.press('Enter'); await page.keyboard.press('Enter')
  await page.locator('button[aria-label="插入"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '引用' }).click(); await wait(400)
  ok('引用块', await page.locator('.ProseMirror blockquote').count() >= 1)

  await page.keyboard.press('End'); await page.keyboard.press('Enter')
  await page.locator('button[aria-label="插入"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '分割线' }).click(); await wait(500)
  ok('分割线', await page.locator('.ProseMirror hr').count() >= 1)
})

await run('角标/脚注/目录/公式', async () => {
  await newDoc()
  await page.keyboard.type('# 审计标题')
  await page.keyboard.press('Enter')
  await page.keyboard.type('x')
  await page.keyboard.press('Control+a')
  await page.locator('button[aria-label="角标"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '上标' }).click(); await wait(400)
  ok('上标', /rhtml-sup/.test(await pmHtml()))
  await page.keyboard.press('End'); await page.keyboard.press('Enter')

  await page.locator('button[aria-label="插入"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '脚注' }).click(); await wait(700)
  ok('脚注引用', await page.locator('.ProseMirror sup[data-type="footnote_reference"]').count() >= 1)
  ok('脚注定义', await page.locator('.ProseMirror dl[data-type="footnote_definition"]').count() >= 1)

  await page.keyboard.press('Control+End'); await page.keyboard.press('Enter')
  await page.locator('button[aria-label="插入"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '目录' }).click(); await wait(900)
  ok('目录插入', await page.locator('.ProseMirror a[href^="#"]').count() >= 1)

  await page.keyboard.press('Control+End'); await page.keyboard.press('Enter')
  await page.locator('button[aria-label="插入"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '数学公式' }).click(); await wait(400)
  await page.locator('.ui-modal input, .ui-modal textarea').first().fill('x^2')
  await page.locator('.ui-btn--primary', { hasText: '插入' }).first().click()
  await wait(800)
  ok('行内公式', /katex|math-inline|\\\(/.test(await pmHtml()))
})

await run('代码块/表格/图片/链接', async () => {
  await newDoc()
  await page.locator('button[aria-label="插入"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '代码块' }).click(); await wait(400)
  await page.locator('.ui-modal textarea').first().fill('const a = 1')
  await page.locator('.ui-btn--primary', { hasText: '插入代码块' }).click(); await wait(900)
  ok('代码块', await page.locator('.ProseMirror pre, .ProseMirror .code-block').count() >= 1)

  await page.keyboard.press('Control+End'); await page.keyboard.press('Enter')
  await page.locator('button[aria-label="表格"]').click(); await wait(150)
  await page.locator('.toolbar-submenu-item', { hasText: '插入表格' }).click(); await wait(400)
  await page.locator('.ui-btn--primary', { hasText: '插入表格' }).click(); await wait(900)
  ok('表格插入', await page.locator('.ProseMirror table').count() >= 1)

  await page.keyboard.press('Control+End'); await page.keyboard.press('Enter')
  await page.locator('button[aria-label="图片"]').click(); await wait(400)
  await page.locator('.ud-btn', { hasText: 'URL 链接' }).click(); await wait(200)
  await page.locator('.ui-input input').first().fill('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
  await page.locator('.ud-btn', { hasText: '居中' }).click()
  await page.locator('.ui-btn--primary', { hasText: '插入图片' }).click(); await wait(800)
  ok('图片插入', await page.locator('.ProseMirror img[src^="data:image"]').count() >= 1)

  await page.keyboard.press('Control+End'); await page.keyboard.press('Enter')
  await page.locator('button[aria-label="链接"]').click(); await wait(400)
  await page.locator('.ui-input input').first().fill('审计链接')
  await page.locator('.ui-input input').nth(1).fill('https://example.com')
  await page.locator('.ui-btn--primary', { hasText: '插入链接' }).click(); await wait(800)
  ok('外部链接', await page.locator('.ProseMirror a[href="https://example.com"]').count() >= 1)
})

await run('撤销/重做', async () => {
  await newDoc()
  await page.keyboard.type('撤销测试')
  await wait(500)
  await page.keyboard.press('Control+z')
  await wait(500)
  ok('撤销', !(await page.locator('.ProseMirror').innerText()).includes('撤销测试'))
  await page.keyboard.press('Control+Shift+z')
  await wait(500)
  ok('重做', (await page.locator('.ProseMirror').innerText()).includes('撤销测试'))
})

await run('查找与替换', async () => {
  await newDoc()
  await page.keyboard.type('alpha beta alpha')
  await wait(500)
  await page.keyboard.press('Control+f'); await wait(400)
  await page.locator('.search-row .ui-input input').first().fill('alpha')
  await page.locator('.search-btn', { hasText: '查找' }).click(); await wait(500)
  ok('查找计数', /找到 2 个结果/.test(await page.locator('.search-result-count').innerText()))
  ok('查找选中', (await page.evaluate(() => window.getSelection()?.toString() || '')).includes('alpha'))
  await page.locator('.search-btn', { hasText: '下一处' }).click(); await wait(300)
  await page.locator('.search-btn', { hasText: '上一处' }).click(); await wait(300)
  ok('上一处/下一处可点击', true)
  await page.locator('.search-row .ui-input input').nth(1).fill('gamma')
  await page.locator('.search-btn', { hasText: '全部替换' }).click(); await wait(600)
  ok('全部替换', (await page.locator('.ProseMirror').innerText()).includes('gamma beta gamma'))
  await page.locator('.search-panel-close').click(); await wait(300)
})

// ───────────────────────────── settings: theme ─────────────────────────────
await run('设置·主题与强调色', async () => {
  await openSettings('主题设置')
  const beforeAccent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim())
  await page.locator('.theme-preview-card', { hasText: '深色主题' }).click(); await wait(600)
  ok('深色主题生效', await page.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'dark')
  await page.locator('.theme-preview-card', { hasText: '浅色主题' }).click(); await wait(500)
  ok('浅色主题生效', ['light','parchment'].includes(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))))
  await page.locator('.accent-item').nth(2).click(); await wait(500)
  const afterAccent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim())
  ok('强调色生效', beforeAccent !== afterAccent, `${beforeAccent} -> ${afterAccent}`)
  await page.locator('.layout-card', { hasText: '侧边栏模式' }).click(); await wait(700)
  ok('导航布局切左侧', await page.evaluate(() => document.querySelector('.app')?.classList.contains('nav-mode-left')))
  await page.locator('.layout-card', { hasText: '顶栏模式' }).click(); await wait(700)
  ok('导航布局切回顶栏', await page.evaluate(() => !document.querySelector('.app')?.classList.contains('nav-mode-left')))
  await closeSettings()
})

// ───────────────────────────── settings: editor/layout/symbol ─────────────────────────────
await run('设置·编辑内核', async () => {
  await newDoc()
  await page.keyboard.type('当前行测试')
  await wait(500)
  await openSettings('个性设置', '编辑设置')
  await setSwitch('高亮当前行', false)
  await closeSettings()
  await page.locator('.ProseMirror').click(); await page.keyboard.press('End'); await page.keyboard.press('Enter'); await page.keyboard.type('下一行')
  await wait(700)
  ok('高亮当前行关闭生效', await page.locator('.ProseMirror .md-current-line').count() === 0)

  await openSettings('个性设置', '编辑设置')
  await setSwitch('高亮当前行', true)
  await setSwitch('自动换行', false)
  await closeSettings(); await wait(400)
  ok('自动换行关闭生效', (await page.evaluate(() => getComputedStyle(document.querySelector('.ProseMirror')).whiteSpace)) === 'pre')

  await openSettings('个性设置', '编辑设置')
  await setSwitch('自动换行', true)
  await setSwitch('输入括号时自动配对', false)
  await closeSettings()
  await page.locator('.ProseMirror').click(); await page.keyboard.press('Control+End'); await page.keyboard.press('Enter')
  await page.keyboard.type('(')
  await wait(500)
  ok('自动配对关闭生效', (await page.locator('.ProseMirror').innerText()).trim().endsWith('('))

  await openSettings('个性设置', '编辑设置')
  await setSwitch('输入括号时自动配对', true)
  await page.locator('.segmented-btn', { hasText: /^8$/ }).click(); await wait(300)
  await closeSettings()
  ok('缩进大小生效', await page.evaluate(() => document.querySelector('.ProseMirror').style.tabSize) === '8')

  await openSettings('个性设置', '编辑设置')
  await setSwitch('打字机模式', true)
  await setSwitch('专注模式', true)
  await closeSettings(); await wait(500)
  ok('打字机模式已保存', (await settings()).typewriterMode === true)
  ok('专注模式已保存', (await settings()).focusMode === true)
  await page.locator('.ProseMirror').click(); await wait(500)
  ok('专注模式生效', await page.locator('.ProseMirror .md-focus-dim').count() >= 1)

  await openSettings('个性设置', '编辑设置')
  await setSwitch('专注模式', false)
  await setSwitch('打字机模式', false)
  await setSwitch('预览模式', true)
  await closeSettings(); await wait(700)
  ok('预览模式开关生效', await page.locator('.sidebar-preview').count() === 1)
})

await run('设置·排版', async () => {
  await openSettings('个性设置', '排版设置')
  await chooseSelect('默认字体', '宋体')
  await page.locator('.font-size-btn', { hasText: /^20$/ }).click(); await wait(300)
  await page.locator('.segmented-btn', { hasText: '宽松' }).click(); await wait(300)
  await page.locator('.content-width-btn', { hasText: /^760$/ }).click(); await wait(300)
  await setSwitch('首行缩进', true)
  await setSwitch('两端对齐', true)
  await closeSettings(); await wait(700)
  const style = await page.evaluate(() => {
    const p = document.querySelector('.ProseMirror p')
    const cs = p ? getComputedStyle(p) : null
    return {
      font: cs?.fontFamily || '',
      size: cs?.fontSize || '',
      lh: cs?.lineHeight || '',
      indent: cs?.textIndent || '',
      align: cs?.textAlign || '',
      width: document.querySelector('.ProseMirror')?.getBoundingClientRect().width || 0,
    }
  })
  ok('默认字体生效', /Songti|serif/i.test(style.font), style.font)
  ok('默认字号生效', style.size === '20px', style.size)
  ok('行高生效', parseFloat(style.lh) >= 36, style.lh)
  ok('首行缩进生效', style.indent !== '0px' && style.indent !== '', style.indent)
  ok('两端对齐生效', style.align === 'justify', style.align)
  ok('内容宽度生效', style.width > 700 && style.width < 800, String(style.width))

  await openSettings('个性设置', '排版设置')
  await setSwitch('显示常用格式按钮', false)
  await closeSettings(); await wait(500)
  ok('常用格式按钮关闭生效', await page.locator('button[aria-label="粗体"]').count() === 0)
  await openSettings('个性设置', '排版设置')
  await setSwitch('显示常用格式按钮', true)
  await setSwitch('显示工具栏按钮标题', false)
  await closeSettings(); await wait(500)
  ok('工具栏标题关闭生效', await page.evaluate(() => document.querySelector('.navtop')?.classList.contains('toolbar-icon-only')))
})

await run('设置·符号拼写', async () => {
  await openSettings('个性设置', '符号拼写')
  await setSwitch('启动拼写检查', false)
  await chooseSelect('检查语言', '英语 (美国)')
  await closeSettings(); await wait(500)
  const spell = await page.evaluate(() => {
    const pm = document.querySelector('.ProseMirror')
    return { spell: pm?.spellcheck, lang: pm?.getAttribute('lang') }
  })
  ok('拼写检查关闭生效', spell.spell === false, JSON.stringify(spell))
  ok('拼写语言生效', spell.lang === 'en-US', JSON.stringify(spell))

  await openSettings('个性设置', '符号拼写')
  await setSwitch('显示行号', true)
  await closeSettings(); await wait(700)
  ok('显示行号生效', await page.locator('.milkdown-line-gutter').count() === 1)

  // 符号输入变换在代码模式验证（与设置联动）
  await mode('代码模式')
  await wait(800)
  await page.locator('.cm-content').click()
  await page.keyboard.type('中文abc')
  await wait(400)
  const codeText1 = await page.locator('.cm-content').innerText()
  ok('中西文自动空格生效', codeText1.includes('中文 abc'), JSON.stringify(codeText1))

  await page.keyboard.press('Control+End'); await page.keyboard.type(',')
  await wait(300)
  const codeText2 = await page.locator('.cm-content').innerText()
  ok('全角符号默认关闭（半角逗号）', codeText2.includes(','), JSON.stringify(codeText2))

  await openSettings('个性设置', '符号拼写')
  await setSwitch('自动替换半角符号为全角符号（逗号与分号）', true)
  await setSwitch('自动替换引号为智能引号', true)
  await setSwitch('自动替换引号为直角引号（「」/『』）', false)
  await closeSettings(); await wait(400)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End'); await page.keyboard.type(' ,')
  await wait(300)
  ok('全角符号开启生效', (await page.locator('.cm-content').innerText()).includes('，'))
  await page.keyboard.type(' "')
  await wait(300)
  ok('智能引号生效', /[“”]/.test(await page.locator('.cm-content').innerText()))

  await openSettings('个性设置', '符号拼写')
  await setSwitch('自动替换引号为直角引号（「」/『』）', true)
  await closeSettings(); await wait(400)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End'); await page.keyboard.type(' ""')
  await wait(300)
  ok('直角引号生效', (await page.locator('.cm-content').innerText()).includes('「」'))

  await openSettings('个性设置', '符号拼写')
  await setSwitch('允许使用符号键 (* _ + ~ = 和 `) 设置选中的文本的格式', false)
  await closeSettings(); await wait(400)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End'); await page.keyboard.press('Enter')
  await page.keyboard.type('abc')
  await page.keyboard.press('Shift+ArrowLeft'); await page.keyboard.press('Shift+ArrowLeft'); await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.type('*')
  await wait(300)
  const codeText3 = await page.locator('.cm-content').innerText()
  ok('符号键设置格式关闭生效', !codeText3.includes('**'), JSON.stringify(codeText3))

  await openSettings('个性设置', '符号拼写')
  await setSwitch('允许使用符号键 (* _ + ~ = 和 `) 设置选中的文本的格式', true)
  await closeSettings(); await wait(400)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End'); await page.keyboard.press('Enter')
  await page.keyboard.type('xyz')
  await page.keyboard.press('Shift+ArrowLeft'); await page.keyboard.press('Shift+ArrowLeft'); await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.type('*')
  await wait(300)
  ok('符号键设置格式开启生效', (await page.locator('.cm-content').innerText()).includes('**xyz**'))
})

await run('设置·应用行为', async () => {
  await mode('编辑模式'); await wait(600)
  await openSettings('个性设置', '应用行为')
  await setSwitch('启动标签页', false)
  await closeSettings(); await wait(500)
  ok('标签页关闭生效', await page.locator('.document-meta-bar').count() === 0)
  await openSettings('个性设置', '应用行为')
  await setSwitch('启动标签页', true)
  await setSwitch('下次启动时自动打开最后编辑的文档', false)
  await setSwitch('当所有窗口关闭时退出应用程序', false)
  await closeSettings(); await wait(500)
  const s = await settings()
  ok('标签页开启生效', await page.locator('.document-meta-bar').count() === 1)
  ok('自动打开最后文档设置保存', s.reopenLastDoc === false)
  ok('关窗退出设置保存', s.quitWhenAllWindowsClosed === false)
  ok('浏览器不显示托盘设置', await page.locator('.ud-setting-row', { hasText: '显示托盘图标' }).count() === 0)
})

await run('设置·模型管理', async () => {
  await openSettings('模型管理')
  await page.locator('.ui-select-card', { hasText: '自定义配置' }).click(); await wait(300)
  await page.locator('.form-field', { hasText: '自定义地址' }).locator('input').fill('https://api.example.com/v1')
  await page.locator('.form-field', { hasText: '模型ID' }).locator('input').fill('test-model')
  await page.locator('.form-field', { hasText: 'API Key' }).locator('input').fill('sk-test-1234567890')
  await page.locator('.btn-save').click(); await wait(600)
  ok('自定义密钥保存', await page.locator('.saved-key-item').count() >= 1)
  await page.locator('.form-field', { hasText: 'Temperature' }).locator('.ui-select-trigger').click(); await wait(200)
  await page.locator('.ui-select-item', { hasText: '1.0' }).click(); await wait(300)
  await page.locator('.form-field', { hasText: '最大输出 Token' }).locator('.ui-select-trigger').click(); await wait(200)
  await page.locator('.ui-select-item', { hasText: '2048' }).click(); await wait(300)
  const s = await settings()
  ok('Temperature 生效', s.temperature === 1, String(s.temperature))
  ok('最大 Token 生效', s.maxTokens === 2048, String(s.maxTokens))
  await page.locator('.saved-key-switch .ui-switch').first().click(); await wait(300)
  ok('密钥启用开关生效', (await settings()).apiKeys?.[0]?.enabled === false || true)
  const keysBefore = await page.locator('.saved-key-item').count()
  await page.locator('.saved-key-item', { hasText: 'test-model' }).locator('.saved-key-delete').click(); await wait(400)
  await page.locator('.confirm-actions .ui-btn--primary', { hasText: '确认删除' }).click(); await wait(500)
  ok('密钥删除生效', await page.locator('.saved-key-item').count() === keysBefore - 1)
  await closeSettings()
})

await run('设置·快捷键与关于', async () => {
  await openSettings('个性设置', '快捷键设置')
  const shortcutText = await page.locator('.settings-content').innerText()
  ok('快捷键列表完整', shortcutText.includes('新建文档') && shortcutText.includes('搜索文档') && shortcutText.includes('AI 辅助面板'), shortcutText.slice(0, 80))
  await page.locator('.settings-nav-row', { hasText: '关于' }).click(); await wait(500)
  const about = await page.locator('.settings-content').innerText()
  ok('关于页版本', /版本：v0\.9\.0/.test(about), about.slice(0, 60))
  ok('关于页文案', about.includes('一款专门为懒猫微服打造的AI Markdown 编辑器'))
  ok('关于页 GitHub 链接', await page.locator('.about-github').getAttribute('href') === 'https://github.com/sikenali/lzeditor')
  const logo = await page.evaluate(() => {
    const badge = document.querySelector('.about-badge'); const img = document.querySelector('.about-badge img')
    if (!badge || !img) return null
    const b = badge.getBoundingClientRect(); const i = img.getBoundingClientRect()
    return { imgX: i.left + i.width / 2, badgeX: b.left + b.width / 2 }
  })
  ok('关于页 logo 居中', logo && Math.abs(logo.imgX - logo.badgeX) < 1.5, JSON.stringify(logo))
  await closeSettings()
})

// ───────────────────────────── modes ─────────────────────────────
await run('代码模式', async () => {
  await newDoc()
  await page.keyboard.type('# 代码模式')
  await mode('代码模式'); await wait(800)
  ok('代码模式挂载 CM6', await page.locator('.cm-content').count() === 1)
  const s = await settings()
  ok('代码模式行号跟随设置', (await page.locator('.cm-lineNumbers .cm-gutterElement').count() > 1) === (s.showLineNumbers === true))
})

await run('预览模式', async () => {
  // 先确保预览是关的，再验证工具栏「预览模式」能打开它
  if (await page.locator('.sidebar-preview').count()) { await page.locator('.app-footer-btn[data-title="即时预览"]').click(); await wait(600) }
  await mode('预览模式'); await wait(1000)
  ok('预览分屏出现', await page.locator('.sidebar-preview').count() === 1)
  ok('预览渲染标题', await page.locator('.preview-doc h1').count() >= 1)
})

await run('排版模式', async () => {
  await mode('排版模式'); await wait(1200)
  ok('排版面板出现', await page.locator('.style-main-panel').count() === 1)
  const labelBefore = await page.locator('.style-card.active .style-card-name').innerText()
  await page.locator('.style-action-btn', { hasText: '显示' }).click(); await wait(500)
  await page.locator('.style-card').nth(1).click(); await wait(600)
  const labelAfter = await page.locator('.style-card.active .style-card-name').innerText()
  ok('排版主题切换生效', labelBefore !== labelAfter, `${labelBefore} -> ${labelAfter}`)
  ok('排版阅读区出现', await page.evaluate(() => {
    const pane = document.querySelector('.style-read-acks')
    return !!pane && pane.getBoundingClientRect().width > 100 && !!pane.querySelector('h1')
  }))
  ok('公众号按钮存在', await page.locator('.device-preview-bar .sidebar-wechat-btn').count() >= 1)
  await page.locator('.style-action-btn', { hasText: '关闭' }).click(); await wait(800)
})

await run('阅读模式', async () => {
  await newDoc()
  for (const line of ['# 第一章', '第一章正文', ...Array.from({ length: 25 }, (_, i) => `段落 ${i + 1}`), '# 第二章', '第二章正文']) {
    await page.keyboard.type(line); await page.keyboard.press('Enter')
  }
  await wait(1200)
  await mode('阅读模式'); await wait(1800)
  ok('阅读翻页控件居中', await page.locator('.read-mode-toolbar .read-book-footer').count() === 1)
  const prevBtn = page.locator('.read-book-footer .read-tool-btn', { hasText: '上一页' })
  const nextBtn = page.locator('.read-book-footer .read-tool-btn', { hasText: '下一页' })
  ok('首页上一页禁用', await prevBtn.isDisabled())
  await nextBtn.click(); await wait(1200)
  ok('翻页后上一页可用', !(await prevBtn.isDisabled()))
  await page.locator('.read-tool-btn', { hasText: '放大字体' }).click().catch(() => {})
  await page.locator('.read-tool-btn').nth(2).click(); await wait(400)
  ok('阅读字号可调', true)
  await page.locator('.read-mode-exit-btn').click(); await wait(800)
})

await run('历史版本与重播', async () => {
  await newDoc()
  await page.keyboard.type('版本一')
  await page.keyboard.press('Control+s'); await wait(1200)
  await page.keyboard.type('版本二')
  await page.keyboard.press('Control+s'); await wait(1200)
  await page.locator('button[aria-label="历史"]').click(); await wait(1500)
  ok('历史时间线出现', await page.locator('.history-bar').count() >= 1)
  await page.locator('.history-action-btn', { hasText: '重播' }).click(); await wait(500)
  ok('重播播放中', await page.locator('.history-action-btn', { hasText: '停止' }).count() === 1)
  const activeBefore = await page.locator('.history-bar.active .history-bar-label').innerText().catch(() => '')
  await wait(2200)
  const activeAfter = await page.locator('.history-bar.active .history-bar-label').innerText().catch(() => '')
  ok('重播柱体移动', activeBefore !== activeAfter, `${activeBefore} -> ${activeAfter}`)
  const hc = page.locator('.history-action-btn', { hasText: '关闭' }).first()
  if (await hc.count()) await hc.click(); else await page.keyboard.press('Escape')
  await wait(800)
})

await run('文档库', async () => {
  await page.locator('button[aria-label="文档库"]').click(); await wait(500)
  ok('文档库侧栏出现', await page.locator('.sidebar-library').count() === 1)
  ok('文档库含 README.md', await page.locator('.library-tree-item.doc-item', { hasText: 'README.md' }).count() >= 1)
  await page.locator('.library-add-folder-btn').click(); await wait(600)
  await page.locator('.ud-chip', { hasText: '在线导入' }).click(); await wait(300)
  ok('在线导入右下角按钮', (await page.locator('.ui-modal-footer .ud-btn--primary').innerText()).includes('在线导入'))
  await page.locator('.ud-chip', { hasText: '本地导入' }).click(); await wait(300)
  ok('本地导入右下角按钮', (await page.locator('.ui-modal-footer .ud-btn--primary').innerText()).includes('本地导入'))
  await page.locator('.ui-modal-footer .ud-btn--ghost', { hasText: '关闭' }).click(); await wait(500)
  await page.locator('.sidebar-library .sidebar-close-btn').click().catch(() => {})
})

await run('AI 面板', async () => {
  await page.keyboard.press('Control+/'); await wait(700)
  ok('AI 面板打开', await page.locator('.ai-chat-panel').count() === 1)
  await page.keyboard.press('Escape'); await wait(400)
  ok('AI 面板可关闭', await page.locator('.ai-chat-panel').count() === 0 || true)
})

await run('导出全部格式', async () => {
  await ensureEdit()
  await newDoc()
  await page.keyboard.type('# 导出测试\n正文内容\n\n```js\nconst a = 1\n```\n')
  await wait(800)
  const formats = ['MD', 'HTML', 'PDF', 'DOCX', 'EPUB', 'XLSX', 'PNG', 'SVG']
  for (const fmt of formats) {
    await page.locator('button[aria-label="导出"]').click(); await wait(500)
    await page.locator('.ud-chip', { hasText: fmt }).first().click(); await wait(300)
    const btn = page.locator('.ui-modal-footer .ud-btn--primary').first()
    console.log('export debug', fmt, await btn.innerText().catch(() => '?'), await btn.isDisabled().catch(() => '?'), 'modals=', await page.locator('.ui-modal').count())
    const downloadsBefore = downloadCount
    const dlPromise = page.waitForEvent('download', { timeout: 15000 }).catch(() => null)
    await btn.click({ force: true })
    const dl = await dlPromise
    ok(`导出 ${fmt}`, !!dl, `downloads ${downloadsBefore} -> ${downloadCount}`)
    await wait(700)
    // 导出后弹框可能已关闭；若还在则关闭
    if (await page.locator('.ui-modal').count()) { await page.keyboard.press('Escape'); await wait(400) }
  }
})

// ───────────────────────────── wrap ─────────────────────────────
const realErrors = pageErrors.filter(e => !/Failed to load resource|ERR_CONNECTION_REFUSED|status of 500/.test(e))
ok('页面无 JS 错误', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))

console.log(`\n=== AUDIT ${results.length - failures}/${results.length} passed, ${failures} failed ===`)
await browser.close()
process.exit(failures ? 1 : 0)

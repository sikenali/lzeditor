import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// Task 1: contentTheme 设置项存在且默认 paper
const types = read('src/shared/types.ts')
const store = read('src/store/settingsStore.ts')
assert.match(types, /contentTheme\??:\s*'paper'\s*\|\s*'slate'\s*\|\s*'forest'/, 'SettingsState 必须有 contentTheme 字段')
assert.match(store, /contentTheme:\s*'paper'/, 'DEFAULT_SETTINGS 必须默认 paper')

// Task 2: 设置页必须含「内容主题」区块与三种主题
const dialog = read('src/components/panels/SettingsDialog.tsx')
assert.match(dialog, /内容主题/, '设置页必须有「内容主题」区块')
for (const id of ['paper', 'slate', 'forest']) {
  assert.match(dialog, new RegExp(`id:\\s*'${id}'`), `内容主题必须有 ${id}`)
}
assert.match(dialog, /u\('contentTheme',\s*t\.id\)/, '内容主题卡片点选必须写 contentTheme')

// Task 3: 编辑区 shell 读 contentTheme，不再硬编码 paper
const editor = read('src/components/editor/MilkdownEditor.tsx')
assert.match(editor, /contentTheme/, 'MilkdownEditor 必须读 contentTheme')
// 精确匹配 shell 的 JSX：className 紧跟 data-content-theme={contentTheme}，证明无硬编码且用变量
assert.match(
  editor,
  /className="lzeditor-editor-shell"\s+data-content-theme=\{contentTheme\}/,
  'shell 必须用 contentTheme 变量且不硬编码 paper',
)

// Task 4: 预览/幻灯片容器写 data-content-theme，内容主题 CSS 覆盖这些容器
const preview = read('src/components/sidebar/SidebarPreview.tsx')
const slideMode = read('src/components/editor/SlideMode.tsx')
// 预览/幻灯片主题在项目自有 CSS（vendored content-themes.css 被强制 scoped 在 shell 下）
const themesCss = read('src/styles/content-theme-sync.css')
assert.match(preview, /data-content-theme/, '预览容器必须写 data-content-theme')
assert.match(slideMode, /data-content-theme/, '幻灯片容器必须写 data-content-theme')
for (const sel of ['.preview-doc[data-content-theme="paper"]', '.read-article-body[data-content-theme="paper"]']) {
  assert.match(themesCss, new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `内容主题 CSS 必须覆盖 ${sel}`)
}

// 评审 Critical #1：内容主题必须用元素级覆盖压过 ACKS 排版主题的「字面色值」，
// 否则预览/阅读的标题/代码块/引用停留在排版主题色（纸面/石板/森林混色）。
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
for (const host of ['.preview-doc', '.read-article-body']) {
  assert.match(themesCss, new RegExp(esc(`${host}[data-content-theme] h1`)), `${host} 标题必须随内容主题色`)
  assert.match(themesCss, new RegExp(esc(`${host}[data-content-theme] pre`)), `${host} 代码块背景必须随内容主题`)
  assert.match(themesCss, new RegExp(esc(`${host}[data-content-theme] blockquote`)), `${host} 引用必须随内容主题`)
  assert.match(themesCss, new RegExp(esc(`${host}[data-content-theme] a`)), `${host} 链接必须随内容主题强调色`)
}

// 评审 Important #2：预览/阅读容器的 data-theme 必须归一化为 'light'/'dark'，
// 不能是 'parchment'（:not([data-theme="light"]) 的暗色守卫会误判）。
assert.match(
  preview,
  /data-theme=\{resolveTheme\(appTheme\) === 'dark' \? 'dark' : 'light'\}/,
  '预览容器 data-theme 必须归一化为 light/dark',
)
assert.match(
  slideMode,
  /data-theme=\{.*resolveTheme\(appTheme\).*'dark' : 'light'\}|data-theme=\{dark \? 'dark' : 'light'\}/,
  '幻灯片容器 data-theme 必须归一化为 light/dark',
)

// 缺陷回归：编辑区 shell 曾把 --doc-bg 内联钉死（G13 钉死逻辑），内联优先级
// 最高，压过 content-themes.css 的 [data-content-theme=…] 块，导致切换内容主题
// 时 --doc-bg 永远停留在 app 主题色、背景不随主题变（文字色却随主题变）。
// 修复：移除 --doc-bg 钉死，让 content-themes.css 完全控制 --doc-bg。
assert.doesNotMatch(
  editor,
  /shell\.style\.setProperty\(["']--doc-bg["']/,
  '编辑区 shell 不得内联钉死 --doc-bg（会压过内容主题的 --doc-bg）',
)

// 表格/代码块圆角：--doc-radius 依赖 lzeditor ds-base token --shape-s/--shape-xs，
// lzeditor 未 vendored ds-base.css，必须在 milkdown-theme.css 补定义，否则
// var(--shape-s) 无值 → --doc-radius 无效 → 表格/代码块圆角 0（方形）。
const milkdownTheme = read('src/additional/milkdown/lzeditor/editor/milkdown-theme.css')
assert.match(milkdownTheme, /--shape-s:\s*8px/, 'milkdown-theme 必须定义 --shape-s（lzeditor ds-base token，表格/代码块圆角）')
assert.match(milkdownTheme, /--shape-xs:\s*4px/, 'milkdown-theme 必须定义 --shape-xs（lzeditor ds-base token）')

// #39 历史面板预览背景随内容主题：预览容器写 data-content-theme，CSS 覆盖 .history-scroll-area
const history = read('src/components/panels/HistoryPanel.tsx')
assert.match(history, /data-content-theme/, '历史面板预览容器必须写 data-content-theme')
assert.match(history, /data-theme=\{resolveTheme\(appTheme\) === 'dark' \? 'dark' : 'light'\}/, '历史容器 data-theme 必须归一化为 light/dark')
assert.match(themesCss, /\.history-scroll-area\[data-content-theme\]/, '内容主题 CSS 必须覆盖 .history-scroll-area')
// 评审 Critical：调色板定义块也必须覆盖 .history-scroll-area（不只表面色重定向），
// 否则 slate/forest/暗色下 --doc-bg 停留在根固定值，内容主题不生效。
for (const id of ['paper', 'slate', 'forest']) {
  assert.match(themesCss, new RegExp(esc(`.history-scroll-area[data-content-theme="${id}"]`)), `内容主题定义必须覆盖 .history-scroll-area[data-content-theme="${id}"]`)
}

console.log('content theme setting ok')

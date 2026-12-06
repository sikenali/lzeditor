// tests/settings-tabs-and-hover.test.mjs
// #131-#134：工具栏 hover 文字统一 / 设置标签顺序 / 主题+模型标签化 / 弹框缩小。
// 静态源码审计（与仓库 boundary 测试同风格）：锁 JSX 形状与 CSS 规则，防回归。

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const toolbar = read('src/components/layout/Toolbar.tsx')
const layoutCss = read('src/styles/layout.css')
const dialog = read('src/components/panels/SettingsDialog.tsx')
const settingsCss = read('src/styles/settings-dialog.css')
const editorTab = read('src/components/panels/settings/EditorSettingsTab.tsx')
const layoutTab = read('src/components/panels/settings/LayoutSettingsTab.tsx')
const symbolTab = read('src/components/panels/settings/SymbolSpellSettingsTab.tsx')
const modelTab = read('src/components/panels/settings/ModelSettingsTab.tsx')

// ── #131：关闭「显示工具栏按钮标题」后，hover 在图标下方弹出文字，样式统一 ──
assert.match(
  toolbar,
  /navtop toolbar\$\{showToolbarLabels \? '' : ' toolbar-icon-only toolbar-hover-labels'\}/,
  '关闭标签时必须加 toolbar-hover-labels，否则 hover 文字不出现',
)
// 统一成 [data-title] 那套 chrome：同组选择器共享同一规则，含 blur 与 chrome 令牌
assert.match(
  layoutCss,
  /\.toolbar-icon-only\.toolbar-hover-labels \.toolbar-btn:hover \.toolbar-label[\s\S]{0,1100}backdrop-filter:\s*blur\(8px\)/,
  'hover 显示 label 必须用 chrome 令牌 + blur（与 footer/statusbar 统一）',
)
assert.match(
  layoutCss,
  /\.toolbar-icon-only\.toolbar-hover-labels \.toolbar-btn:focus-visible \.toolbar-label/,
  '键盘 focus-visible 也显示 label',
)
assert.doesNotMatch(
  layoutCss,
  /\.toolbar-icon-only \.toolbar-btn\[data-title\]:hover::after[\s\S]{0,40}font-size:\s*11px/,
  '不能残留 11px 的旧 hover 样式（已统一为 12px chrome）',
)

// ── #132：三个标签内的分区顺序（按 export 里的渲染调用顺序） ──
const renderOrder = (src, names) => {
  // 取 export 块（最后一次出现 `export const` 到文件尾）
  const exportBlock = src.slice(src.lastIndexOf('export const'))
  const positions = names.map(n => exportBlock.indexOf(`render${n}`))
  assert.ok(positions.every(p => p >= 0), `渲染调用缺失: ${names.join(',')}`)
  return positions
}
// 编辑设置：编辑模式 → 编辑器内核
{
  const [a, b] = renderOrder(editorTab, ['EditModeSection', 'KernelSection'])
  assert.ok(a < b, '编辑设置必须「编辑模式」在「编辑器内核」之前')
}
// 排版设置：工具栏 → 段落排版 → 内容排版
{
  const [a, b, c] = renderOrder(layoutTab, ['ToolbarSection', 'ParagraphSection', 'ContentSection'])
  assert.ok(a < b && b < c, '排版设置必须 工具栏→段落排版→内容排版')
}
// 符号拼写：Markdown 快捷符号 → 拼写检查
{
  const [a, b] = renderOrder(symbolTab, ['MarkdownSection', 'SpellCheckSection'])
  assert.ok(a < b, '符号拼写必须「Markdown 快捷符号」在「拼写检查」之前')
}
// 符号拼写：Markdown 快捷符号区内部，「显示行号」排第一位
{
  const mdBlock = symbolTab.slice(symbolTab.indexOf('MarkdownSection'), symbolTab.indexOf('SpellCheckSection'))
  const [line, allow] = [mdBlock.indexOf('显示行号'), mdBlock.indexOf('允许使用符号键')]
  assert.ok(line >= 0 && allow >= 0 && line < allow, '「显示行号」必须在 Markdown 快捷符号区排第一')
}

// ── #133：主题设置 + 模型设置标签化（subs 驱动，复用同一标签条） ──
for (const label of ['外观主题', '内容主题', '强调色', '导航布局']) {
  assert.match(dialog, new RegExp(`label: '${label}'`), `主题设置子标签「${label}」缺失`)
}
for (const label of ['模型制造商', '自定义配置']) {
  assert.match(dialog, new RegExp(`label: '${label}'`), `模型设置子标签「${label}」缺失`)
}
// 主题视图按 subTab 渲染对应区块
assert.match(dialog, /subTab === 'content'/, '内容主题必须按 subTab 渲染')
assert.match(dialog, /subTab === 'accent'/, '强调色必须按 subTab 渲染')
assert.match(dialog, /subTab === 'nav'/, '导航布局必须按 subTab 渲染')
// 页面头部卡片移除（有标签条后重复）
assert.doesNotMatch(dialog, /page-header-card/, '主题设置页面头部卡片已移除')
assert.doesNotMatch(modelTab, /page-header-card/, '模型设置页面头部卡片已移除')
// 模型设置接 subTab，不再内部维护 configTab 副本
assert.match(modelTab, /subTab === 'custom' \? 'custom' : 'provider'/, '模型 configTab 必须收敛自 subTab')
assert.doesNotMatch(modelTab, /useState<ConfigTab>\(/, '模型 tab 不得再维护内部 configTab 副本')
// 主题视图仍是 4 个可切换区块（非平铺）
assert.match(dialog, /settings-subtabs/, '必须有子标签条容器')

// ── #134：弹框缩小 ──
assert.match(dialog, /PANEL_WIDTH = '66vw'/, '弹窗宽 66vw')
assert.match(dialog, /PANEL_HEIGHT = '76vh'/, '弹窗高 76vh')
assert.match(dialog, /PANEL_MAX_WIDTH = 920/, '弹窗最大宽 920')
// 内边距收紧，内容更协调
assert.match(settingsCss, /\.settings-section\s*\{[^}]*padding:\s*20px 24px/, 'settings-section 内边距收紧为 20/24')

console.log('settings tabs & hover ok')

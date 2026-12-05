import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// 1. About GitHub：不再 hover 文字，链接本身是手型光标、点击跳转
const about = read('src/components/panels/settings/AboutSettingsTab.tsx')
assert.doesNotMatch(about, /UiTip text="访问 GitHub 仓库"/, 'GitHub 链接不应再有 hover 文字提示')
assert.match(about, /href="https:\/\/github\.com\/sikenali\/lzeditor"/, 'GitHub 链接必须可点击跳转')
const settingsCss = read('src/styles/settings-dialog.css')
assert.match(settingsCss, /\.about-github\s*\{[\s\S]{0,220}cursor:\s*pointer/, 'GitHub 图标必须是手型光标')

// 2. 下拉选项字体更小、一行显示
const uiCss = read('src/styles/ui.css')
assert.match(uiCss, /\.ui-select-item-label\s*\{\s*font-size:\s*12px/, '下拉选项字号必须缩小到 12px')
assert.match(uiCss, /\.ui-select-item-text\s*\{[\s\S]{0,120}flex-direction:\s*row/, '下拉选项必须一行显示（row）')
assert.doesNotMatch(uiCss, /\.ui-select-item-text\s*\{\s*display:\s*flex;\s*flex-direction:\s*column/, '下拉选项不得再纵向两行')

// 3. 模型测试按钮：图标 + hover「测试连接」，与编辑/删除同风格
const model = read('src/components/panels/settings/ModelSettingsTab.tsx')
assert.match(model, /<UiTip text="测试连接">/, '测试按钮必须有「测试连接」hover 文字')
assert.match(model, /className="saved-key-test"/, '测试按钮必须复用编辑/删除的图标按钮样式')
assert.match(model, /aria-label="测试连接"/, '测试按钮必须有可访问名')
assert.doesNotMatch(model, /连通性正常/, '测试按钮不再显示长文字状态')

// 4. 无文档时页脚中心按钮可点击但无效（与历史按钮一致，不使用 disabled）
const footer = read('src/components/layout/Footer.tsx')
assert.match(footer, /const noDoc = showWelcome \|\| activeDocId == null/, '无文档/欢迎页必须判定为不可用')
for (const t of ['大纲', '即时预览', '排版预览']) {
  assert.match(footer, new RegExp(`data-title="${t}"[\\s\\S]{0,160}if \\(noDoc\\) return`), `${t}按钮无文档时点击无效`)
}
assert.doesNotMatch(footer, /disabled=\{noDoc\}/, '页脚按钮不得再用 disabled（要能点击）')
const layoutCss = read('src/styles/layout.css')
assert.match(layoutCss, /\.app-footer-btn:disabled\s*\{[^}]*cursor:\s*not-allowed/, '禁用态必须不可点')
assert.doesNotMatch(layoutCss, /\.app-footer-btn:disabled\s*\{[^}]*opacity/, '页脚禁用态不得置灰')

// 5. 无文档时导出按钮可点击但无效（顶栏 + 左侧 rail + 导出弹框确认按钮）
const toolbar = read('src/components/layout/Toolbar.tsx')
assert.match(toolbar, /aria-label="导出"[\s\S]{0,160}if \(noDoc\) return/, '顶栏导出按钮无文档时点击无效')
assert.doesNotMatch(toolbar, /aria-label="导出" disabled=\{noDoc\}/, '顶栏导出按钮不得再用 disabled')
const leftNav = read('src/components/layout/LeftNav.tsx')
assert.match(leftNav, /if \(dialog === 'export' && \(st\.showWelcome \|\| st\.activeDocId == null\)\) return/, '侧边栏导出无文档时点击无效')
assert.doesNotMatch(leftNav, /btn\('ri-download-2-line', '导出'[\s\S]{0,80}noDoc\)/, '侧边栏导出按钮不得再用 disabled')
const exportDialog = read('src/components/panels/ExportDialog.tsx')
assert.match(exportDialog, /const noDoc = showWelcome \|\| activeDocId == null/, '导出弹框必须判定无文档')
assert.match(exportDialog, /disabled=\{exporting\}/, '导出弹框确认按钮只在导出中禁用')
assert.doesNotMatch(exportDialog, /disabled=\{exporting \|\| noDoc\}/, '导出弹框确认按钮无文档时不再禁用')
assert.match(exportDialog, /ud-btn--unavailable/, '导出弹框无文档时按钮不得置灰')
assert.match(exportDialog, /if \(noDoc\) return/, '导出弹框必须有无文档兜底')
assert.match(layoutCss, /\.toolbar-btn:disabled\s*\{[^}]*cursor:\s*not-allowed/, '顶栏禁用态必须不可点')
assert.match(layoutCss, /\.rail-btn:disabled\s*\{[^}]*cursor:\s*not-allowed/, 'rail 禁用态必须不可点')
assert.doesNotMatch(layoutCss, /\.toolbar-btn:disabled\s*\{[^}]*opacity/, '顶栏禁用态不得置灰')
assert.doesNotMatch(layoutCss, /\.rail-btn:disabled\s*\{[^}]*opacity/, 'rail 禁用态不得置灰')
const settingsCssExport = read('src/styles/settings-dialog.css')
assert.match(settingsCssExport, /\.ud-btn--primary\.ud-btn--unavailable:disabled[\s\S]{0,120}opacity:\s*1/, '导出弹框禁用态不得置灰')

// 6. 选中态背景必须跟随强调色（外观主题/模型配置/下拉选项/布局/密钥选中）
const settingsCss2 = read('src/styles/settings-dialog.css')
assert.match(settingsCss2, /\.theme-preview-card\.active\s*\{[^}]*background:\s*var\(--accent-a5\)/, '外观主题选中背景必须随强调色')
assert.match(settingsCss2, /\.layout-card\.active\s*\{[^}]*background:\s*var\(--accent-a5\)/, '布局选中背景必须随强调色')
assert.match(settingsCss2, /\.saved-key-item\.active\s*\{[^}]*background:\s*var\(--accent-a5\)/, '模型密钥选中背景必须随强调色')
assert.match(settingsCss2, /\.theme-card-check[\s\S]{0,160}background:\s*var\(--accent-primary\)/, '选中勾选徽标必须随强调色')
const uiCss2 = read('src/styles/ui.css')
assert.match(uiCss2, /\.ui-select-card\.active\s*\{[^}]*background:\s*var\(--accent-a5\)/, '模型制造商/自定义配置选中背景必须随强调色')
assert.match(uiCss2, /\.ui-select-item\.active\s*\{[^}]*background:\s*var\(--accent-a10\)/, '下拉选项选中背景必须随强调色')
assert.match(uiCss2, /\.ui-select-item:hover[^{]*\{[^}]*background:\s*var\(--accent-a5\)/, '下拉选项 hover 背景必须随强调色')
assert.match(uiCss2, /\.ui-check\.on\s*\{[^}]*color:\s*var\(--accent-primary\)/, '勾选态必须随强调色')

// 7. 字体：采用 lzc2vsdx 的默认字体栈（Space Grotesk 界面 + Inter 正文 + 系统中文字体）
const tokens = read('src/styles/tokens.css')
assert.match(tokens, /--font-display:\s*'Space Grotesk',\s*'PingFang SC',\s*'Microsoft YaHei',\s*'Noto Sans SC'/, '界面字体必须为 Space Grotesk + 中文回落')
assert.match(tokens, /--font-family:\s*'Inter',\s*'PingFang SC',\s*'Microsoft YaHei',\s*'Noto Sans SC'/, '正文/默认字体必须优先 Inter + 系统中文字体，盒子上回落 Noto')
assert.match(tokens, /--font-family-cn:\s*'PingFang SC',\s*'Microsoft YaHei',\s*'Noto Sans SC'/, '中文字体栈必须与 lzc2vsdx 对齐')
const appCss = read('src/styles/app.css')
assert.match(appCss, /\.toolbar-label[\s\S]{0,500}font-family:\s*var\(--font-display\)/, 'UI chrome 必须使用 Space Grotesk 界面字体')

console.log('final ui tweaks ok')

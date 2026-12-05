// tests/ui-feedback-audit.test.mjs
// 全面交互反馈审计：每个标签/按钮/选项/开关操作后都有对应反馈，插入操作
// 端到端路由到真实命令/对话框。静态源码审计（与仓库 boundary 测试同风格）。
//
// 覆盖面：
// - 顶栏/左导航 所有按钮、菜单 → 面板开关 / 对话框 / 命令 / 模式切换
// - 插入菜单（图片/链接/代码/公式/图表/表情/表格/引言/引用/脚注/目录/分割线）
//   → 打开对应对话框 或 映射到真实 yeli 命令（无静默 no-op）
// - 每个插入对话框的提交 → onInsert（内容真正写入编辑器）
// - 每个设置开关 onChange → settingsStore.updateSetting
// - 表格操作按光标上下文置灰（禁用项不执行）
// - 未打开文档门控（#76/#59）：AI/查找/模式可点但无反应
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const actions = read('src/components/layout/editorActions.tsx')
const toolbar = read('src/components/layout/Toolbar.tsx')
const leftNav = read('src/components/layout/LeftNav.tsx')
const app = read('src/App.tsx')
const behaviorTab = read('src/components/panels/settings/BehaviorSettingsTab.tsx')
const editorTab = read('src/components/panels/settings/EditorSettingsTab.tsx')
const layoutTab = read('src/components/panels/settings/LayoutSettingsTab.tsx')
const spellTab = read('src/components/panels/settings/SymbolSpellSettingsTab.tsx')
const modelTab = read('src/components/panels/settings/ModelSettingsTab.tsx')
const historyPanel = read('src/components/panels/HistoryPanel.tsx')
const searchPanel = read('src/components/panels/SearchPanel.tsx')
const deviceBar = read('src/components/panels/DevicePreviewBar.tsx')
const exportDialog = read('src/components/panels/ExportDialog.tsx')
const aiPanel = read('src/components/editor/AIPanel.tsx')
const wechatPanel = read('src/components/panels/WechatThemePanel.tsx')
const emojiDialog = read('src/components/panels/EmojiDialog.tsx')
const welcome = read('src/components/layout/WelcomeScreen.tsx')
const footer = read('src/components/layout/Footer.tsx')
const imageDialog = read('src/components/panels/ImageDialog.tsx')
const linkDialog = read('src/components/panels/LinkDialog.tsx')
const tableDropdown = read('src/components/panels/TableDropdown.tsx')
const formulaDialog = read('src/components/panels/FormulaDialog.tsx')
const chartDialog = read('src/components/panels/ChartDialog.tsx')

// ── 1. 命令映射完整性：每个启用项必须路由到 对话框 或 真实 yeli 命令 ─────────
test('格式菜单每个启用项 → 面板 或 真实 yeli 命令（无静默 no-op）', () => {
  // PANEL_ACTIONS：打开对话框；其余经 FORMAT_MAP → YELI_COMMAND 执行真实命令
  assert.match(actions, /const PANEL_ACTIONS = new Set\(\[([^\]]+)\]\)/, '必须有对话框动作集合')
  assert.match(actions, /FORMAT_MAP: Record<string, FormatCommand> = \{[\s\S]*?\}/, '格式动作映射存在')
  assert.match(actions, /YELI_COMMAND: Partial<Record<FormatCommand, string>> = \{[\s\S]*?heading-6['"]?\s*:\s*'insert\.heading6'[\s\S]*?paragraph:\s*'insert\.paragraph'/, '每个命令名 → 真实 yeli command-registry id')
  // 关键命令都有 yeli 语义（不是空壳）
  for (const cmd of ['selection.bold', 'selection.italic', 'selection.link', 'insert.quote', 'insert.bullet-list', 'insert.numbered-list', 'insert.task', 'insert.divider', 'insert.intro', 'insert.toc', 'insert.footnote', 'insert.heading1', 'insert.section', 'insert.heading3', 'insert.heading4', 'insert.heading5', 'insert.heading6', 'insert.paragraph']) {
    assert.ok(actions.includes(cmd), `yeli 命令 ${cmd} 必须映射到 facade 命令`)
  }
})

test('插入菜单项全部覆盖：引言/引用/表情/代码/公式/图表/目录/脚注/分割线', () => {
  // INSERT_ITEMS 每一项的 action 要么进 PANEL_ACTIONS（开对话框），要么进 INSERT_MAP（真实命令）
  const insertItems = /INSERT_ITEMS: MenuItem\[\] = \[([\s\S]*?)\n\]/.exec(actions)?.[1] ?? ''
  const panelActions = /PANEL_ACTIONS = new Set\(\[([^\]]+)\]\)/.exec(actions)?.[1] ?? ''
  const insertMap = /INSERT_MAP: Record<string, FormatCommand> = \{([\s\S]*?)\}/.exec(actions)?.[1] ?? ''
  for (const item of insertItems.matchAll(/action:\s*'([a-zA-Z]+)'/g)) {
    const a = item[1]
    const isPanel = panelActions.includes(`'${a}'`)
    const isMapped = new RegExp(`\\b${a}:`).test(insertMap) || new RegExp(`\\b${a}:`).test(/FORMAT_MAP: Record<string, FormatCommand> = \{([\s\S]*?)\}/.exec(actions)?.[1] ?? '')
    assert.ok(isPanel || isMapped, `插入项「${a}」必须打开对话框或映射到真实命令`)
  }
  // 每个对话框动作在 App.tsx 里都有对应挂载（反馈 = 对话框出现）
  for (const panel of ['image', 'link', 'code', 'formula', 'table', 'emoji', 'chart']) {
    assert.match(app, new RegExp(`insertPanel === '${panel}'`), `插入面板 ${panel} 必须在 App 挂载对应对话框`)
  }
})

test('表格操作按光标上下文置灰，启用项执行真实表格命令', () => {
  // 有 TABLE_OP_TO_YELI 的项才在表格内启用；无命令的项恒置灰（不静默 no-op）
  const tableOp = /TABLE_OP_TO_YELI: Partial<Record<string, string>> = \{([\s\S]*?)\}/.exec(actions)?.[1] ?? ''
  for (const op of ['colBefore', 'col', 'row', 'delCol', 'delRow', 'headerRow', 'delete']) {
    assert.ok(tableOp.includes(`${op}: 'table.`), `表格操作 ${op} 必须映射到 table.* 命令`)
  }
  // 只有映射了命令的项才由 applyTableItems 根据上下文启用（其余恒置灰）
  assert.match(actions, /item\.disabled && item\.action && TABLE_OP_TO_YELI\[item\.action\]/, '表格项启用条件必须依赖 TABLE_OP_TO_YELI 存在')
})

test('模式切换（预览/代码/排版/阅读）都产生可见反馈', () => {
  // preview → setShowPreview；code → setAppMode 翻转；style/read → setAppMode 切换
  assert.match(actions, /action === 'preview'[\s\S]*?setShowPreview\(next\)/, '预览 → 切换分屏预览（可见反馈）')
  assert.match(actions, /action === 'code'[\s\S]*?setAppMode\(st\.codeMode \? 'edit' : 'code'\)/, '代码/编辑 → 切换 appMode（可见反馈）')
  assert.match(actions, /action === 'style' \|\| action === 'slide'[\s\S]*?setAppMode\(st\.appMode === action \? 'edit' : action\)/, '排版/幻灯片 → 切换 appMode（可见反馈）')
})

test('新建菜单（新建/打开文件/打开文件夹）都触发真实动作', () => {
  assert.match(actions, /NEW_ITEMS: MenuItem\[\] = \[[\s\S]*?action: 'new'/, '新建菜单有「新建文档」')
  assert.match(actions, /NEW_ITEMS: MenuItem\[\] = \[[\s\S]*?action: 'openFile'/, '新建菜单有「打开文件」')
  assert.match(actions, /NEW_ITEMS: MenuItem\[\] = \[[\s\S]*?action: 'openFolder'/, '新建菜单有「打开文件夹」')
  // onMenuAction 路由到对应处理器
  assert.match(toolbar, /action === 'new'[\s\S]*?newDocument\(\)/, '新建 → newDocument')
  assert.match(toolbar, /action === 'openFile'[\s\S]*?openFileDialog\(\)/, '打开文件 → openFileDialog')
  assert.match(toolbar, /action === 'openFolder'[\s\S]*?openFolderDialog\(\)/, '打开文件夹 → openFolderDialog')
})

// ── 2. 面板开关反馈 ──────────────────────────────────────────────────────
test('顶栏/左导航面板按钮都切换对应 store 状态（可见反馈）', () => {
  // 文档库 / 大纲 / 查找 → setShowX 翻转
  assert.match(toolbar, /aria-label="文档库"[\s\S]*?setShowLibrary\(!showLibrary\)/, '文档库 → 切换文档库面板')
  assert.match(toolbar, /aria-label="大纲"[\s\S]*?setShowOutline\(!showOutline\)/, '大纲 → 切换大纲面板')
  assert.match(toolbar, /aria-label="查找"[\s\S]*?setShowSearch\(!showSearch\)/, '查找 → 切换查找替换面板')
  // 历史 / 导出 / 设置 → 模式或对话框
  assert.match(toolbar, /aria-label="历史"[\s\S]*?setAppMode\(appMode === 'history' \? 'edit' : 'history'\)/, '历史 → 切换历史模式')
  assert.match(toolbar, /aria-label="导出"[\s\S]*?setOpenPanel\(openPanel === 'export' \? 'none' : 'export'\)/, '导出 → 切换导出对话框')
  assert.match(toolbar, /aria-label="设置"[\s\S]*?setOpenPanel\(openPanel === 'settings' \? 'none' : 'settings'\)/, '设置 → 切换设置对话框')
  // 左导航同款路由
  assert.match(leftNav, /togglePanel\('library'\)/, '左导航文档库 → togglePanel')
  assert.match(leftNav, /togglePanel\('outline'\)/, '左导航大纲 → togglePanel')
  assert.match(leftNav, /togglePanel\('search'\)/, '左导航查找 → togglePanel')
  assert.match(leftNav, /toggleMode\('history'\)/, '左导航历史 → toggleMode')
  assert.match(leftNav, /toggleDialog\('export'\)/, '左导航导出 → toggleDialog')
  assert.match(leftNav, /toggleDialog\('settings'\)/, '左导航设置 → toggleDialog')
})

// ── 3. 每个插入对话框提交 → onInsert（内容真正写入编辑器） ────────────────
test('每个插入对话框的提交都调用 onInsert（内容写入编辑器 + 关闭）', () => {
  const dialogs = {
    'ImageDialog.tsx': /onInsert\(url\.trim\(\)/,
    'LinkDialog.tsx': /onInsert\(text\.trim\(\) \|\| url\.trim\(\)/,
    'CodeDialog.tsx': /onInsert\(code\.trim\(\)/,
    'FormulaDialog.tsx': /onInsert\(formula\.trim\(\)/,
    'EmojiDialog.tsx': /onInsert\(emojiData\.emoji\)/,
    'ChartDialog.tsx': /onInsert\(dataUrl, title \|\| '图表', chartType\)/,
    'TableDropdown.tsx': /onInsert\(rows, cols, cells/,
  }
  for (const [file, re] of Object.entries(dialogs)) {
    const src = read(`src/components/panels/${file}`)
    assert.match(src, re, `${file} 提交必须调用 onInsert（反馈 = 内容写入）`)
  }
  // App 里每个插入处理器都实际写入 facade（insertText）并关闭对话框
  for (const handler of ['insertImage', 'insertLink', 'insertCode', 'insertFormula', 'insertEmoji', 'insertTable', 'insertChart']) {
    assert.match(app, new RegExp(`const ${handler}`), `App 必须有 ${handler}`)
  }
  assert.match(app, /facade\?\.insertText|facade\.insertText\(md,/, '插入内容必须写入编辑器 facade')
  assert.match(app, /closeInsert\(\)/, '插入完成必须关闭对话框')
})

// ── 4. 设置开关 → settingsStore.updateSetting ─────────────────────────────
test('每个设置开关 onChange 都写入 settingsStore（可见反馈）', () => {
  for (const tab of [behaviorTab, editorTab, layoutTab, spellTab]) {
    assert.match(tab, /onChange=\{ v => u\('([a-zA-Z]+)', v\) \}/, '设置开关必须经 u(key, v) 写入 store')
  }
  assert.match(modelTab, /const u = s\.updateSetting/, '模型设置 u = updateSetting')
  assert.match(modelTab, /onChange=\{\(\) => s\.toggleApiKey/, '模型 API 开关 → toggleApiKey')
})

// ── 5. 未打开文档门控（#76/#59）──────────────────────────────────────────
test('未打开文档时 AI/查找/模式可点但无反应（门控守卫存在）', () => {
  // #107：AI 在欢迎页允许独立使用，不再限制；仍确认 panelVisible 开关存在。
  assert.match(toolbar, /useAIStore\.getState\(\)/, 'AI 面板控制走 useAIStore')
  assert.match(toolbar, /openAI/, '工具栏保留 AI 按钮入口')
  assert.match(toolbar, /#107：未打开文档时查找替换可点但无反应[\s\S]*?if \(noDoc\) return/, '查找有未开文档守卫')
  assert.match(actions, /优化 #59：未打开文档时预览\/代码\/排版\/阅读[\s\S]*?if \(st\.showWelcome \|\| st\.activeDocId == null\) return/, '模式切换有未开文档守卫')
})

// ── 6. 菜单按钮点击后菜单实际打开（flyout） ──────────────────────────────
test('顶栏/左导航每个下拉菜单按钮都绑定 flyout.open', () => {
  for (const key of ['new', 'format', 'table', 'insert', 'sup-sub', 'mode']) {
    assert.match(toolbar, new RegExp(`flyout\\.open\\('${key}'`), `顶栏菜单「${key}」点击 → flyout.open`)
  }
  assert.match(toolbar, /flyout\.close\(\)/, '菜单动作后关闭 flyout（反馈 = 菜单收起）')
  // 左导航菜单同样
  assert.match(leftNav, /flyout\.open\(key, ref\.current\)/, '左导航菜单点击 → flyout.open')
})

// ── 7. 快捷键操作（Ctrl+O 打开文件 / Ctrl+Shift+P 预览等）已接命令 ────────
test('主要快捷键绑定到命令（反馈 = 与点击按钮一致）', () => {
  assert.match(app, /saveCurrentDoc/, 'Ctrl+S 保存接线存在')
  assert.match(app, /openFileDialog|importSingleFile/, '打开文件接线存在')
})

// ── 8. 历史面板：回滚/重播/关闭都有反馈 ──────────────────────────────────
test('历史面板回滚/重播/关闭都有可见反馈', () => {
  assert.match(historyPanel, /handleRollback/, '回滚按钮 → handleRollback（反馈 = 恢复到该版本）')
  assert.match(historyPanel, /handleReplay/, '重播按钮 → handleReplay（反馈 = 逐版本播放）')
  // 重播中按钮文案变「停止」（replaying 状态反馈）
  assert.match(historyPanel, /replaying \? '停止' : '重播'/, '重播中显示「停止」（反馈 = 状态切换）')
  assert.match(historyPanel, /onClick=\{onClose\}/, '关闭按钮 → onClose')
  assert.match(historyPanel, /handleBarClick\(v\.id\)/, '点版本柱 → 跳转该版本')
})

// ── 9. 查找替换：搜索/替换/选项都有反馈 ──────────────────────────────────
test('查找替换搜索/替换/选项都驱动真实操作', () => {
  assert.match(searchPanel, /facade\.findNext\(\)/, '查找下一个 → facade.findNext')
  assert.match(searchPanel, /facade\.findPrev\(\)/, '查找上一个 → facade.findPrev')
  assert.match(searchPanel, /facade\.replaceCurrent\(replaceTerm\)/, '替换当前 → facade.replaceCurrent')
  assert.match(searchPanel, /facade\.replaceAll\(replaceTerm\)/, '全部替换 → facade.replaceAll')
  // 大小写/全词/正则 开关 → 本地状态
  assert.match(searchPanel, /checked=\{caseSensitive\} onChange=\{setCaseSensitive\}/, '大小写开关 → setCaseSensitive')
  assert.match(searchPanel, /checked=\{wholeWord\} onChange=\{setWholeWord\}/, '全词开关 → setWholeWord')
  assert.match(searchPanel, /checked=\{useRegex\} onChange=\{setUseRegex\}/, '正则开关 → setUseRegex')
})

// ── 10. 设备预览栏：平台切换/复制/主题面板都有反馈 ───────────────────────
test('设备预览栏平台切换与操作都有反馈', () => {
  assert.match(deviceBar, /onClick=\{\(\) => setPlatform\(tab\.value\)\}/, '平台标签 → setPlatform（反馈 = 切换设备画布）')
  assert.match(deviceBar, /onClick=\{p\.onCopyWechat\}/, '复制 → onCopyWechat')
  assert.match(deviceBar, /onClick=\{p\.onToggleThemePanel\}/, '主题面板 → onToggleThemePanel')
})

// ── 11. 导出对话框：格式/文件名/开关/纸张/方向都有反馈 ───────────────────
test('导出对话框格式选择与设置开关都驱动状态', () => {
  assert.match(exportDialog, /onClick=\{\(\) => setFormat\(fmt\.id\)\}/, '格式卡 → setFormat（反馈 = 选中高亮）')
  assert.match(exportDialog, /handleExport/, '导出按钮 → handleExport')
  assert.match(exportDialog, /onChange=\{v => updateSetting\('includeTOC', v\)\}/, '目录开关 → updateSetting')
  assert.match(exportDialog, /onChange=\{v => updateSetting\('includeLineNumbers', v\)\}/, '行号开关 → updateSetting')
  assert.match(exportDialog, /onChange=\{v => updateSetting\('includePageNumbers', v\)\}/, '页码开关 → updateSetting')
  assert.match(exportDialog, /onChange=\{setPaperSize\}/, '纸张 → setPaperSize')
  assert.match(exportDialog, /onChange=\{setOrientation\}/, '方向 → setOrientation')
})

// ── 12. AI 侧边栏：应用/撤销/复制/停止/输入都有反馈 ─────────────────────
test('AI 侧边栏应用/撤销/复制/停止/输入都驱动操作', () => {
  assert.match(aiPanel, /onClick=\{onApply\}/, '应用 → onApply（反馈 = 写入文档）')
  assert.match(aiPanel, /onClick=\{onUndo\}/, '撤销 → onUndo')
  assert.match(aiPanel, /onClick=\{onCopy\}/, '复制 → onCopy')
  assert.match(aiPanel, /onClick=\{stop\}/, '停止生成 → stop')
  assert.match(aiPanel, /setPanelInput\(e\.target\.value\)/, '输入框 → setPanelInput')
  assert.match(aiPanel, /onClick=\{\(\) => useAIStore\.getState\(\)\.hidePanel\(\)\}/, '关闭 → hidePanel')
  assert.match(aiPanel, /setSelectedModelId\(e\.target\.value\)/, '模型下拉框 → setSelectedModelId（#95）')
})

// ── 13. 公众号主题面板：标签/强调色/背景/标题选项都有反馈 ────────────────
test('公众号主题面板标签与选项都驱动 override', () => {
  assert.match(wechatPanel, /onClick=\{\(\) => setTab\(t\.key\)\}/, '标签 → setTab（反馈 = 切换面板）')
  assert.match(wechatPanel, /patchOverride\(\{ accent: color \}\)/, '强调色选项 → patchOverride')
  assert.match(wechatPanel, /patchOverride\(\{ accent: e\.target\.value \}\)/, '强调色输入 → patchOverride')
  assert.match(wechatPanel, /patchOverride\(\{ bg: opt\.bg \}\)/, '背景选项 → patchOverride')
  assert.match(wechatPanel, /applyHeadingOption\(opt\)/, '标题选项 → applyHeadingOption')
  assert.match(wechatPanel, /onToggle/, '折叠头 → onToggle')
})

// ── 14. 各插入对话框内部控件都驱动状态（可选/输入/步进/类型） ───────────
test('插入对话框内部控件都驱动本地状态并提交', () => {
  assert.match(imageDialog, /onClick=\{\(\) => setUseUrl\(false\)\}/, '图片：URL/上传切换')
  assert.match(imageDialog, /onUpload\(uploadFile, align\)/, '图片：上传 → onUpload')
  assert.match(linkDialog, /onClick=\{\(\) => setLinkType\('external'\)\}/, '链接：外链切换')
  assert.match(linkDialog, /onClick=\{\(\) => setLinkType\('internal'\)\}/, '链接：内链切换')
  assert.match(linkDialog, /checked=\{newTab\} onChange=\{setNewTab\}/, '链接：新标签开关')
  assert.match(tableDropdown, /setRows\(next\)/, '表格：行数步进')
  assert.match(tableDropdown, /setCols\(next\)/, '表格：列数步进')
  assert.match(tableDropdown, /handleChangeTableType\(t\.id\)/, '表格：表头类型切换')
  assert.match(tableDropdown, /onClick=\{handleAddCol\}/, '表格：加列')
  assert.match(formulaDialog, /onClick=\{\(\) => setFormula\(ex\.formula\)\}/, '公式：示例选择')
  assert.match(formulaDialog, /onChange=\{setFormula\}/, '公式：输入')
  assert.match(chartDialog, /onClick=\{\(\) => setChartType\(ct\.id\)\}/, '图表：类型切换')
  assert.match(chartDialog, /onChange=\{setTitle\}/, '图表：标题输入')
  assert.match(chartDialog, /checked=\{showLegend\} onChange=\{setShowLegend\}/, '图表：图例开关')
})

// ── 15. 欢迎屏/页脚：操作都有反馈 ────────────────────────────────────────
test('欢迎屏与页脚按钮都驱动操作', () => {
  assert.match(welcome, /openRecentDoc\(doc\)/, '欢迎屏：点最近文档 → 打开')
  assert.match(welcome, /handleClearRecent/, '欢迎屏：清空最近 → 清列表')
  assert.match(footer, /setShowWelcome\(true\)/, '页脚：回欢迎屏')
  assert.match(footer, /setShowOutline\(!showOutline\)/, '页脚：大纲开关')
  assert.match(footer, /setShowPreview\(n\); updateSetting\('previewModeEnabled', n\)/, '页脚：预览开关（同步设置）')
  assert.match(footer, /setAppMode\(appMode === 'style' \? 'edit' : 'style'\)/, '页脚：排版模式开关')
})

// 其它主要页面功能按钮「已实现且接线」的自动化断言（源码级）。
// 覆盖：编辑/代码模式工具栏、阅读模式、历史面板、设置中心、导出、页脚、左侧导航。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── 编辑/代码模式 顶部工具栏 Toolbar ──
const toolbar = read('src/components/layout/Toolbar.tsx')
const tbLabels = ['新建', '文档库', '查找', '大纲', '导出', '设置', '历史', '模式', '插入', '格式', 'AI 助手', '图片', '链接', '表格', '粗体', '斜体', '删除线', '角标', '关闭', '最小化']
for (const l of tbLabels) assert.match(toolbar, new RegExp(`aria-label="${l}"`), `工具栏按钮 ${l}`)
assert.ok((toolbar.match(/onClick/g) || []).length > 0, '工具栏按钮有 onClick 接线')
assert.match(toolbar, /setAppMode/, '模式切换接线')

// ── 阅读模式 ReadMode ──
const rm = read('src/components/editor/ReadMode.tsx')
for (const t of ['上一页', '下一页', '放大字体', '缩小字体']) assert.match(rm, new RegExp(t), `阅读模式按钮 ${t}`)
assert.match(rm, /read-mode-exit-btn/, '退出阅读按钮')
for (const h of ['go\\(-1\\)', 'go\\(1\\)', "setAppMode\\('edit'\\)", 'setReadFontSize', 'setReadLayout', 'read-book-footer', 'read-footer-sep']) {
  assert.match(rm, new RegExp(h), `阅读模式接线 ${h}`)
}
assert.doesNotMatch(rm, /setShowOutline/, 'ReadMode 不再直接切换大纲（走主界面大纲按钮）')
assert.doesNotMatch(rm, /read-mode-label/, '阅读模式不显示文档标题')
assert.doesNotMatch(rm, /read-page-indicator|read-progress/, '底栏页码/进度点移除')

// ── 历史面板 HistoryPanel ──
const hp = read('src/components/panels/HistoryPanel.tsx')
assert.match(hp, /history-action-btn/, '历史操作按钮')
for (const h of ['handleReplay', 'handleRollback', 'onClose']) assert.match(hp, new RegExp(h), `历史接线 ${h}`)

// ── 设置中心 SettingsDialog ──
const sd = read('src/components/panels/SettingsDialog.tsx')
for (const t of ['设置中心', '自定义颜色']) assert.match(sd, new RegExp(t), `设置 ${t}`)
assert.doesNotMatch(sd, /恢复默认/, '设置中心不得再有恢复默认入口')
assert.ok((sd.match(/onClick/g) || []).length > 0, '设置项有 onClick 接线')

// ── 导出 ExportDialog ──
const ed = read('src/components/panels/ExportDialog.tsx')
assert.match(ed, /导出文档/, '导出对话框标题')
assert.ok((ed.match(/onClick/g) || []).length > 0, '导出按钮有 onClick 接线')

// ── 页脚 Footer ──
const ft = read('src/components/layout/Footer.tsx')
for (const t of ['即时预览', '大纲', '查找与替换', '排版预览', '返回初始化界面']) assert.match(ft, new RegExp(t), `页脚按钮 ${t}`)
assert.match(ft, /app-footer-btn/, '页脚按钮类')
assert.ok((ft.match(/onClick/g) || []).length > 0, '页脚按钮有 onClick 接线')

// ── 左侧导航 LeftNav ──
const ln = read('src/components/layout/LeftNav.tsx')
for (const t of ['编辑导航']) assert.match(ln, new RegExp(t), `左导航 ${t}`)
assert.match(ln, /rail-menu-btn/, '左导航菜单按钮类')

console.log('pages buttons ok')

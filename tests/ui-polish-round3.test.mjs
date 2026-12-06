import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const preview = read('src/components/sidebar/SidebarPreview.tsx')
const outline = read('src/components/sidebar/SidebarOutline.tsx')

// 预览侧栏不得再有「预览」标题
assert.doesNotMatch(preview, /sidebar-header-title">预览/, 'SidebarPreview 不得再有「预览」标题')
// 大纲侧栏标题为「大纲」（#158：目录 → 大纲）
assert.match(outline, /sidebar-header-title">大纲/, 'SidebarOutline 标题必须为「大纲」')
// #158：大纲条目不得再带原生 title（hover 文字）提示
assert.doesNotMatch(outline, /outline-jump-btn[^>]*title=/, '大纲条目不得再有原生 title 提示')

// ── 页脚：右侧信息挪到左侧下方 ──
const layout = read('src/styles/layout.css')
// 页脚右侧信息必须排在左侧下方（grid 两行），文字缩小
assert.match(layout, /\.app-footer\s*\{[^}]*display:\s*grid/, '.app-footer 必须改 grid 布局')
assert.match(layout, /\.app-footer-right\s*\{[^}]*font-size:\s*1[01]px/, '.app-footer-right 文字必须缩小到 ~11px')

// ── 设置窗口：更紧凑 + 固定尺寸 ──
const settings = read('src/components/panels/SettingsDialog.tsx')
assert.match(settings, /PANEL_MAX_WIDTH\s*=\s*920/, '设置窗口 maxWidth 必须 920（#134 紧凑化）')
assert.match(settings, /PANEL_HEIGHT\s*=\s*'76vh'/, '设置窗口 height 必须 76vh（#134 紧凑化）')

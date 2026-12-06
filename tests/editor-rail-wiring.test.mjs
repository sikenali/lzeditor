import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const app = read('src/App.tsx')
const preview = read('src/components/sidebar/SidebarPreview.tsx')
const css = read('src/styles/scroll-rail.css')

// 编辑/代码模式编辑器右缘必须显示唯一一条 rail：hideEditorRail 恒 false
assert.match(app, /const hideEditorRail = false/, '编辑器 rail 不得再硬编码隐藏')
assert.match(app, /hideRail=\{hideEditorRail\}/, '编辑器/代码编辑器按 hideEditorRail 挂 rail')

// 预览面板 rail 保持视觉隐藏（不出现第二条）
assert.match(preview, /scroll-rail--hidden/, '预览 rail 必须保持 scroll-rail--hidden')

// 编辑器 rail 用 scroll-rail--preview 窄轨样式
assert.match(css, /\.lzeditor-editor-shell \.scroll-rail--preview/, '编辑器 rail 用 preview 窄轨样式')

console.log('editor rail wiring checks passed')

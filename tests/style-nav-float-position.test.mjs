import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const css = read('src/styles/slide-mode.css')
const panel = read('src/components/panels/StyleMainPanel.tsx')

// 1. 浮导航按钮已从样式面板移除（工具栏上移后，章节导航不再需要浮在正文上方）
assert.doesNotMatch(panel, /className="main-nav-float"/, '浮导航已移至预览区外部')

// 2. nav-float-btn 死 CSS 已随 ReadMode 删除（无 tsx 引用，不再保留）
assert.doesNotMatch(css, /\.nav-float-btn\s*\{/, 'nav-float-btn 死 CSS 应已随 ReadMode 删除')

console.log('style nav-float position ok')

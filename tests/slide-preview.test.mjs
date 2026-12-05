import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const src = readFileSync(new URL('../src/components/editor/SlideMode.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/styles/slide-mode.css', import.meta.url), 'utf8')

assert.match(src, /slide-preview-mini/, '必须有小窗预览元素')
assert.match(src, /slide-preview-toggle/, '必须有显隐切换按钮')
assert.match(css, /\.slide-preview-mini/, '小窗预览样式必须存在')
assert.match(src, /previewVisible/, '必须有预览显隐状态')
assert.match(src, /useState\(false\)/, '小窗默认隐藏（初始 false）')
// 切换按钮位于编辑模式按钮附近（同一工具栏内）
assert.match(src, /slide-preview-toggle[\s\S]*slide-exit-btn/, '切换按钮须在编辑模式按钮之前')
console.log('slide-preview ok')

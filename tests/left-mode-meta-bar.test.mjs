import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const app = read('src/App.tsx')
const layoutCss = read('src/styles/layout.css')

// 左模式不再隐藏标签栏
assert.doesNotMatch(layoutCss, /\.app\.nav-mode-left \.document-meta-bar\s*\{[^}]*display:\s*none/, '左模式标签栏不应再被 display:none 隐藏（#82）')

// 左布局：DocumentMetaBar 应在 .app-left-body 之前（横跨全宽贴合其下），且不在 .app-center 内
const leftStart = app.indexOf('const leftLayout')
const metaInLeft = app.indexOf('<DocumentMetaBar />', leftStart)
const bodyInLeft = app.indexOf('<div className="app-left-body">', leftStart)
const centerInLeft = app.indexOf('<div className="app-center">', leftStart)
assert.ok(metaInLeft > -1, '左布局必须渲染 DocumentMetaBar（#82）')
assert.ok(metaInLeft < bodyInLeft, '左布局 DocumentMetaBar 应在 .app-left-body 之前横跨全宽（#82）')
assert.ok(metaInLeft < centerInLeft, '左布局 DocumentMetaBar 不再位于 .app-center 内（#82）')
console.log('left-mode meta bar layout ok')

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// 幻灯片模式必须存在
assert.match(read('src/components/editor/SlideMode.tsx'), /export const SlideMode/, 'SlideMode 组件必须存在')
assert.match(read('src/styles/slide-mode.css'), /\.slide-canvas/, '幻灯片 CSS 必须存在')
const actions = read('src/components/layout/editorActions.tsx')
assert.match(actions, /label: '幻灯片模式'/, '菜单项必须含幻灯片模式')
assert.match(actions, /action: 'slide'/, '菜单动作必须是 slide')
const app = read('src/App.tsx')
assert.match(app, /appMode === 'slide'/, 'App 必须渲染 slide 模式')
assert.match(app, /<SlideMode\b/, 'App 必须挂载 SlideMode')
const types = read('src/shared/types.ts')
assert.match(types, /'slide'/, 'appMode 联合类型必须含 slide')
const slideMode = read('src/components/editor/SlideMode.tsx')
const slideCss = read('src/styles/slide-mode.css')
// 分页命门（#152）：幻灯片正文用原生 markdown HTML（真实 h1/h2/h3，供 H1/H2 分页），
// 不得再走 ACKS 主题化——renderAcksArticleWithVars 会把 H2/H3 改写为 <section> 丢分页。
assert.doesNotMatch(slideMode, /renderAcksArticleWithVars/, 'SlideMode 不得使用 ACKS 主题化（分页命门）')
assert.match(slideMode, /mdToHtml\(md, undefined, \{ lines: true \}\)/, 'SlideMode 必须用原生 markdown HTML 渲染（保留 data-line）')
assert.doesNotMatch(slideCss, /\.md-doc\s*\{|\.ms-doc\s*\{/, '幻灯片排版不得再依赖 ACKS .md-doc/.ms-doc')
assert.match(slideCss, /:is\(\.slide-content, \.slide-preview-mini-content\) h1/, '幻灯片正文必须有编辑器同款排版规则')
// 溢出适配（#146）：缩放居中收缩不裁标题；极端溢出改内部滚动；可用高取画布实际内边距
assert.match(slideCss, /transform-origin: center center/, '溢出缩放必须居中收缩（不裁标题）')
assert.match(slideCss, /is-scrollable[\s\S]*overflow-y:\s*auto/, '极端溢出必须内部滚动兜底')
assert.match(slideMode, /getComputedStyle\(canvas\)/, '缩放可用高必须取画布实际内边距（不超估）')
assert.match(slideMode, /ResizeObserver/, '画布尺寸变化必须重算缩放')
console.log('slide-mode ok')

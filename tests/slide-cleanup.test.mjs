import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ReadMode 组件与 read-mode.css 应整体删除
assert.ok(!existsSync(new URL('../src/components/editor/ReadMode.tsx', import.meta.url)), 'ReadMode.tsx 应删除')
assert.ok(!existsSync(new URL('../src/styles/read-mode.css', import.meta.url)), 'read-mode.css 应删除')

// 应用状态不再有 read 模式
const app = read('src/App.tsx')
assert.doesNotMatch(app, /ReadMode/, 'App 不得再引用 ReadMode')
assert.doesNotMatch(app, /'read'/, 'App 不得再引用 read 模式')
const types = read('src/shared/types.ts')
assert.doesNotMatch(types, /'read'/, 'types 不得含 read')
const modeLayout = read('src/utils/modeLayout.ts')
assert.doesNotMatch(modeLayout, /'read'/, 'modeLayout 不得含 read')

// 菜单只有幻灯片模式，无阅读模式
const actions = read('src/components/layout/editorActions.tsx')
assert.doesNotMatch(actions, /label: '阅读模式'/, '菜单不得含阅读模式')

// 工具栏类名已改为 slide-*，无 read-* 残留
const slideCss = read('src/styles/slide-mode.css')
assert.match(slideCss, /\.slide-toolbar/, '幻灯片工具栏样式必须存在')
const slideTsx = read('src/components/editor/SlideMode.tsx')
assert.doesNotMatch(slideTsx, /read-mode-toolbar|read-tool-btn|read-book-footer|read-mode-inline|read-font-size-value|read-mode-exit-btn|read-mode-controls/, 'SlideMode 不得再用 read-* 类')

console.log('slide-cleanup ok')

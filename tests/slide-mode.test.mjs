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
console.log('slide-mode ok')

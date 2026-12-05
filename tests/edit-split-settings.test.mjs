import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// #148：编辑设置新增「分屏模式」——编辑内容与即时预览左右分屏、常驻显示；
//       预览关闭按钮同时关掉设置，回到编辑单栏。
// #149：显示模式的代码分屏右上角提供关闭按钮，关闭后回到编辑单栏。
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const types = read('src/shared/types.ts')
const store = read('src/store/settingsStore.ts')
const tab = read('src/components/panels/settings/EditorSettingsTab.tsx')
const app = read('src/App.tsx')
const preview = read('src/components/sidebar/SidebarPreview.tsx')
const code = read('src/components/editor/CodeEditor.tsx')

assert.match(types, /editPreviewSplit\?: boolean/, '类型必须声明 editPreviewSplit')
assert.match(store, /editPreviewSplit:\s*false/, '设置默认关闭分屏模式')
assert.match(tab, /label="分屏模式"/, '编辑设置必须有「分屏模式」选项')
assert.match(
  tab,
  /label="分屏模式" desc="编辑内容与即时预览内容左右分屏显示"/,
  '分屏模式文案必须说明编辑与即时预览左右分屏'
)
assert.match(tab, /u\('editPreviewSplit', v\)/, '分屏模式开关必须写入设置')

assert.match(
  app,
  /shouldShowRightPreview\(\{\s*showPreview:\s*showPreview \|\| editPreviewSplit/,
  '分屏模式开启后必须常驻显示右侧即时预览'
)
assert.match(preview, /updateSetting\('editPreviewSplit', false\)/, '预览关闭按钮必须同时关掉分屏模式')

assert.match(code, /onCloseSplit\?: \(\) => void/, '代码编辑器必须接收关闭分屏回调')
assert.match(code, /code-mode-strip-btn--close/, '代码分屏右上角必须有专属关闭按钮样式')
assert.match(code, /data-title="关闭代码分屏"/, '代码分屏关闭按钮必须有提示文字')
assert.match(app, /onCloseSplit=\{\(\) => updateSetting\('editCodeSplit', false\)\}/, '关闭代码分屏必须回到编辑单栏')

console.log('edit split settings ok')

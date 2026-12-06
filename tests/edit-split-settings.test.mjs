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
  /splitPreviewActive = editPreviewSplit && showPreview && \(appMode === 'edit' \|\| appMode === 'code'\) && !!activeDocId/,
  '分屏模式开关开 + 即时预览点击后才进入中心区左右分屏（splitPreviewActive）'
)
assert.match(
  tab,
  /if \(!v\) useEditorStore\.getState\(\)\.setShowPreview\(false\)/,
  '分屏开关开启只武装（不立即进分屏）；关闭才清掉即时预览'
)
assert.match(
  app,
  /showPreview: showPreview && !editPreviewSplit/,
  '分屏模式开启后不再走 360px 窄右栏（与手动预览互斥，避免双份预览）'
)
assert.match(app, /<div className="edit-preview-split">/, '必须渲染 50/50 分屏容器')
assert.match(app, /<SidebarPreview split \/>/, '分屏模式必须把即时预览放进分屏容器')
assert.match(app, /splitPreviewActive\)/, '编辑/代码模式必须按 splitPreviewActive 分支渲染')
assert.match(preview, /updateSetting\('editPreviewSplit', false\)/, '预览关闭按钮必须同时关掉分屏模式')
assert.match(preview, /split\?: boolean/, 'SidebarPreview 必须接收 split 变体（占满 50% 右半）')
assert.match(preview, /sidebar-preview-wrapper--split/, 'split 变体必须去掉固定宽度/拖拽手柄')
const appCss = read('src/styles/app.css')
assert.match(appCss, /\.edit-preview-split\s*\{[\s\S]*?display: flex/, '必须有 .edit-preview-split 容器样式')
assert.match(appCss, /flex: 1 1 50%/, '分屏两侧必须各占 50%')
assert.match(appCss, /\.edit-preview-split > \.sidebar-preview-wrapper--split \.sidebar-resize-handle\s*\{[\s\S]*?display: none/, '50/50 固定分屏必须隐藏拖拽手柄')

assert.match(code, /onCloseSplit\?: \(\) => void/, '代码编辑器必须接收关闭分屏回调')
assert.match(code, /code-mode-strip-btn--close/, '代码分屏右上角必须有专属关闭按钮样式')
assert.match(code, /data-title="关闭代码分屏"/, '代码分屏关闭按钮必须有提示文字')
assert.match(app, /onCloseSplit=\{\(\) => updateSetting\('editCodeSplit', false\)\}/, '关闭代码分屏必须回到编辑单栏')

console.log('edit split settings ok')

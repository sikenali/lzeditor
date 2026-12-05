import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── #128：顶栏模式从底部滑入、左导航模式从右侧滑入 ──
const appCss = read('src/styles/app.css')
assert.match(appCss, /\.device-preview-bar,\s*\n\.slide-toolbar\s*\{[\s\S]*?lz-toolbar-slide-up/, '预览/幻灯片工具条必须从底部滑入')
assert.match(appCss, /\.app\.nav-mode-left \.device-preview-bar,\s*\n\.app\.nav-mode-left \.slide-toolbar\s*\{[\s\S]*?animation-name: lz-toolbar-slide-left/, '左导航模式必须从右侧滑入')
assert.match(appCss, /@keyframes lz-toolbar-slide-up[\s\S]*?translateY\(24px\)/, '底部滑入关键帧')
assert.match(appCss, /@keyframes lz-toolbar-slide-left[\s\S]*?translateX\(24px\)/, '右侧滑入关键帧')

// ── #129：带标题/无标题表格在预览里要能区分，子菜单 8 个操作都有映射 ──
const tableDropdown = read('src/components/panels/TableDropdown.tsx')
assert.match(tableDropdown, /type === 'with-header' \? '标题' : '内容'/, '切换表格类型时必须更新首行占位文字')
const actions = read('src/components/layout/editorActions.tsx')
const tableOps = ['insert', 'colBefore', 'col', 'row', 'delCol', 'delRow', 'headerRow', 'delete']
for (const op of tableOps) {
  assert.match(actions, new RegExp(`action: '${op}'`), `表格子菜单缺少操作 ${op}`)
}
assert.match(actions, /colBefore: 'table\.insert-column-left'/, '左侧插列映射')
assert.match(actions, /col: 'table\.insert-column-right'/, '右侧插列映射')
assert.match(actions, /row: 'table\.insert-row-below'/, '下方插行映射')
assert.match(actions, /delCol: 'table\.delete-column'/, '删除列映射')
assert.match(actions, /delRow: 'table\.delete-row'/, '删除行映射')
assert.match(actions, /headerRow: 'table\.toggle-header-row'/, '切换标题行映射')
assert.match(actions, /delete: 'table\.delete-table'/, '删除表格映射')

// ── #130：跨升级/重装的数据镜像 + 存储路径编辑框 ──
const backup = read('src/utils/persistBackup.ts')
assert.match(backup, /KEY_PREFIX = 'lzeditor-'/, '镜像必须覆盖 lzeditor-* 数据键')
assert.match(backup, /api\.stateSave/, 'Electron 走 IPC 镜像')
assert.match(backup, /fetch\('\/api\/state'/, 'lpk/网页端走后端镜像')
assert.match(backup, /localStorage\.getItem\(key\) != null\) continue/, '只补缺失键，不覆盖本机现有数据')

const main = read('src/main.tsx')
assert.match(main, /await hydratePersistentState\(\)/, '启动时必须先恢复镜像数据')
assert.match(main, /rehydrateEditorStoreFromStorage\(\)/, '恢复后必须重新载入文档目录')

const server = read('server/src/index.ts')
assert.match(server, /STATE_FILE = path\.join\(DATA_DIR, 'state\.json'\)/, '后端镜像必须落在持久卷')
assert.match(server, /p === '\/api\/state' \|\| p === '\/state'/, '后端必须提供 state 读写接口')
assert.match(server, /p === '\/api\/storage-path' \|\| p === '\/storage-path'/, '后端必须提供存储路径接口')
assert.match(server, /function persistAppState[\s\S]*?catch/, '只读卷落盘必须静默失败（Review Focus 4）')

const behavior = read('src/components/panels/settings/BehaviorSettingsTab.tsx')
assert.match(behavior, /<UiInput[\s\S]*?storagePath/, '存储路径必须改成可编辑输入框')
assert.match(behavior, /getDefaultStoragePath/, '空值时显示平台默认路径')

const storage = read('src/utils/storagePath.ts')
assert.match(storage, /app\.getPath\('documents'\)|getStoragePath/, 'Electron 默认读取系统文档目录')
assert.match(storage, /'\/api\/storage-path'/, 'lpk 读取持久卷挂载路径')

console.log('ui/persist fixes ok')

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const actions = read('src/components/layout/editorActions.tsx')
const app = read('src/App.tsx')
const sidebarPreview = read('src/components/sidebar/SidebarPreview.tsx')
const appCss = read('src/styles/app.css')
const modeLayout = read('src/utils/modeLayout.ts')
const milkdown = read('src/components/editor/MilkdownEditor.tsx')

// ── 模式菜单四项：预览/代码(编辑)/排版/幻灯片（Milkdown 默认 edit，CM6 独立成代码模式）──
assert.match(actions, /label: '预览模式', action: 'preview'/, '模式菜单必须有预览模式')
assert.match(actions, /label: codeMode \? '编辑模式' : '代码模式'/, '代码/编辑同一菜单项：文案随编辑器模式（codeMode）翻转（优化 #57：点排版/幻灯片不跳变）')
assert.match(actions, /export function getModeItems\(codeMode: boolean\)/, '模式菜单项必须是 getModeItems(codeMode) 函数（动态文案）')
assert.match(actions, /label: '排版模式', action: 'style'/, '模式菜单必须有排版模式')
assert.match(actions, /label: '幻灯片模式', action: 'slide'/, '幻灯片模式必须在模式菜单里')

// ── 预览模式驱动分屏预览，不再弹模态面板 ──
const modeBlock = actions.match(/const modeAction[\s\S]*?\n  \}, \[\]\)/)?.[0] ?? ''
assert.match(modeBlock, /st\.setShowPreview\(next\)/, '预览模式必须驱动右栏分屏预览')
assert.doesNotMatch(modeBlock, /setOpenPanel\(/, '模式动作不应再弹模态预览面板')
assert.match(modeBlock, /st\.appMode !== 'edit' && st\.appMode !== 'code'/, '预览开时左栏不锁编辑：仅非编辑/代码视图归位到编辑')
assert.match(modeBlock, /action === 'code'/, '代码模式动作必须存在')
assert.match(modeBlock, /st\.setShowPreview\(false\)/, '样式/幻灯片模式必须关分屏预览（独占全区域）')
assert.match(modeBlock, /st\.appMode === action \? 'edit' : action/, '样式/幻灯片模式必须可切换回来')
assert.match(sidebarPreview, /useScrollSync/, '分屏预览必须接滚动同步')

// ── Toolbar/LeftNav 用 getModeItems(appMode)（动态文案翻转）──
const toolbar = read('src/components/layout/Toolbar.tsx')
const leftNav = read('src/components/layout/LeftNav.tsx')
assert.match(toolbar, /getModeItems\(codeMode\)/, '顶栏模式菜单必须用 getModeItems(codeMode)')
assert.match(leftNav, /getModeItems\(codeMode\)/, '左侧导航模式菜单必须用 getModeItems(codeMode)')

// ── 排版模式：左源码 + 右栏样式面板，样式面板不独占内容区 ──
assert.match(app, /class="style-mode-stack">|className="style-mode-stack"/, '排版模式必须把样式面板装进右栏')
assert.match(app, /app-right-panel--style/, '排版模式右栏必须有专属宽度')
// 代码/历史/阅读不给右栏留位的排除逻辑集中在 modeLayout.shouldShowRightPreview/shouldShowRightPanel
assert.match(modeLayout, /appMode === 'edit' \|\| appMode === 'code'/, '预览分屏左栏可为编辑或代码')

// 两种导航布局下点「样式」都得有面板承载：只把预览藏掉而面板不出现，用户看到的就是点了没反应
const topLayout = app.match(/const topLayout = \([\s\S]*?<\/>\n  \)/)?.[0] ?? ''
const leftLayout = app.match(/const leftLayout = \([\s\S]*?<\/div>\n  \)/)?.[0] ?? ''
assert.equal(topLayout.length > 0, true, '必须能定位到顶部布局')
assert.equal(leftLayout.length > 0, true, '必须能定位到左侧布局')
assert.match(topLayout, /style-mode-stack/, '顶部布局点「样式」必须有样式面板')
assert.match(leftLayout, /style-mode-stack/, '左侧布局点「样式」必须有样式面板')

// ── 滚动同步需要唯一滚动容器：CM6 .cm-scroller 拥有滚动 ──
const codeEditorCss = read('src/styles/code-editor.css')
const scrollerBlock = codeEditorCss.match(/\.cm-scroller\s*\{[\s\S]*?\}/)?.[0] ?? ''
assert.match(scrollerBlock, /overflow: auto/, '滚动同步的唯一滚动容器必须是 .cm-scroller')
assert.doesNotMatch(appCss, /cm6-editor-container|--lz-/, 'CM6 死 CSS 与 --lz-* 变量应已清理')

// ── 幻灯片模式：整块替换编辑区，按标题分页 ──
const slideMode = read('src/components/editor/SlideMode.tsx')
assert.match(modeBlock, /action === 'slide'/, '模式动作必须能切进幻灯片模式')
assert.match(app, /<SlideMode \/>/, '幻灯片模式必须整块替换编辑区')
assert.match(modeLayout, /appMode !== 'slide'/, '幻灯片模式不给右栏留位')
assert.match(slideMode, /paginateSlides\(/, '幻灯片模式必须接分页引擎')
assert.match(slideMode, /OWN_ACTION/, '点击翻页必须放过链接和按钮')
assert.match(slideMode, /slideHtml\(/, '幻灯片模式必须按张渲染')
assert.match(slideMode, /registerOutlineJumper/, '目录跳转必须接大纲 jumper')

// ── 默认进入编辑模式（所见即所得），而非代码模式 ──
const store = read('src/store/editorStore.ts')
assert.match(store, /appMode: 'edit' as const/, '默认必须进入编辑模式（WYSIWYG）而非代码模式')
assert.doesNotMatch(store, /appMode: 'code' as const/, '默认不得再是代码模式')

// ── 编辑/代码模式互切：切换瞬间从活跃 facade 捕获真实光标行（#36）──
const setAppModeBlock = store.match(/setAppMode:[\s\S]*?\n  \},/)?.[0] ?? ''
assert.match(store, /lineColFromSource/, 'setAppMode 必须用 lineColFromSource 换算行列')
assert.match(setAppModeBlock, /getEditorFacade\(\)/, 'setAppMode 必须读活跃 facade')
assert.match(setAppModeBlock, /\.getSelection\(\)/, 'setAppMode 必须读活跃 facade 选区')
assert.match(milkdown, /facade\.getSelection\(\)[\s\S]*?lineColFromSource\(facade\.getText\(\)/, 'Milkdown 光标跟踪必须用源码偏移换算行列')
assert.match(milkdown, /cursor\?\.line > 1/, '恢复只对非首行生效，避免首行切换跳动')

// ── #70：保存抽成可参数化 saveCurrentDoc(docId)，新增 savedMdByDoc 未保存判定 ──
const saveUtil = read('src/utils/saveCurrentDoc.ts')
assert.match(saveUtil, /export async function saveCurrentDoc\(docId\?: string\)/, '保存必须抽成可参数化 saveCurrentDoc(docId?)')
assert.match(saveUtil, /return true/, '保存成功必须返回 true')
assert.match(saveUtil, /return false/, '保存失败/取消必须返回 false')
assert.match(saveUtil, /setSavedMd\(/, '保存成功后必须记 savedMdByDoc')
assert.match(store, /savedMdByDoc/, 'store 必须有 savedMdByDoc')
assert.match(store, /setSavedMd: \(docId/, 'store 必须有 setSavedMd')
const unsaved = read('src/utils/unsaved.ts')
assert.match(unsaved, /isDocUnsaved/, '必须导出 isDocUnsaved')
assert.match(unsaved, /unsavedOpenDocIds/, '必须导出 unsavedOpenDocIds')
// 历史锁：recordVersion/addVersion 只在保存路径调用，markdownUpdated 不触发记录版本
assert.doesNotMatch(read('src/services/versionApi.ts'), /markdownUpdated/, 'markdownUpdated 不得触发记录版本')

console.log('mode boundary checks passed')

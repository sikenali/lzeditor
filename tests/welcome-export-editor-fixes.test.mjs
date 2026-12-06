import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const welcome = read('src/components/layout/WelcomeScreen.tsx')
const recent = read('src/utils/recentDocs.ts')
const exportDialog = read('src/components/panels/ExportDialog.tsx')
const gutter = read('src/components/editor/MilkdownLineGutter.tsx')
const theme = read('src/additional/milkdown/lzeditor/editor/milkdown-theme.css')
const margin = read('src/additional/milkdown/lzeditor/editor/keys/margin-click-plugin.ts')

// ── 欢迎页：去掉动作按钮组与页脚，最近文档最多 5 条且可清除 ──
assert.doesNotMatch(welcome, /welcome-actions/, '欢迎页不应再有动作按钮组')
assert.doesNotMatch(welcome, /welcome-footer/, '欢迎页不应再有页脚')
assert.match(welcome, /RECENT_LIMIT = 5/, '最近文档上限必须是 5')
assert.match(welcome, /recent\.length > 0/, '没有最近文档时不渲染该组件')
assert.match(welcome, /clearRecentDocs/, '清除按钮必须调用 clearRecentDocs')
assert.match(welcome, /welcome-recent-clear/, '清除入口必须是图标按钮')
assert.match(recent, /RECENT_CLEARED_KEY/, '清除最近文档要记录清除时间（不删正文）')

// ── 导出：去掉右侧预览内容，固定高度 ──
assert.doesNotMatch(exportDialog, /ud-right-content/, '导出界面不应再有右侧预览区')
assert.match(exportDialog, /height=\{600\}/, '导出界面必须有固定高度 600')

// ── 行号按源码行序号等距定位，保证每行都有独立位置 ──
assert.match(gutter, /pad \+ \(n - 1\) \* step - scrollTop/, '行号必须按行序号等距定位')
assert.doesNotMatch(gutter, /top > window\.innerHeight/, '行号不得按 window.innerHeight 丢弃行（保证每行都有编号）')
// 首次挂载：编辑器异步挂载，必须轮询到 .ProseMirror 再测量，并在字体稳定后补测
assert.match(gutter, /retry = setTimeout\(attach/, '行号必须轮询等待编辑器挂载')
assert.match(gutter, /document\.fonts\?\.ready/, '行号必须在字体/布局稳定后补测')
assert.match(gutter, /step <= 0 \|\| viewH <= 0\) return null/, '未量到行高/视口前不得渲染一堆堆在顶部的行号')

// ── 排版模式大纲跳转：滚动容器必须进 state，否则 scrollTo 永远拿不到容器 ──
const stylePanel = read('src/components/panels/StyleMainPanel.tsx')
assert.match(stylePanel, /const \[scrollContainer, setScrollContainer\]/, '排版面板必须把滚动容器放进 state')
assert.match(stylePanel, /container: scrollContainer/, '大纲跳转必须使用已挂载的滚动容器')

// ── 打开文档也要统计字数/字符（onChange 只在编辑后触发）──
const app = read('src/App.tsx')
assert.match(app, /setWordCount\(countWords\(editorMd\)\)/, '打开/切换文档时必须统计字数')
assert.match(app, /setCharCount\(countChars\(editorMd\)\)/, '打开/切换文档时必须统计字符数')

// ── 行号栏与光标行列必须用同一份序列化 md，否则块边界不同会行号对不上 ──
const milkdownEditor = read('src/components/editor/MilkdownEditor.tsx')
assert.match(milkdownEditor, /setGutterMd\(text\)/, '行号栏必须使用编辑器序列化出来的 md')
assert.match(milkdownEditor, /MilkdownLineGutter md=\{gutterMd\}/, '行号栏必须接收对齐后的 md')
const milkdownCss = read('src/additional/milkdown/milkdown.css')
assert.match(milkdownCss, /left:\s*max\(0px, calc\(50% - var\(--document-width\)/, '窄窗口/分屏时行号栏必须 clamp 在视口内')
// CM6 gutter 也要贴正文左缘：按内容列宽算平移量，CSS 用 transform 平移
const codeEditor = read('src/components/editor/CodeEditor.tsx')
assert.match(codeEditor, /--cm-gutter-shift/, '代码模式必须计算 gutter 平移量')
const codeCss = read('src/styles/code-editor.css')
assert.match(codeCss, /translateX\(var\(--cm-gutter-shift, 0px\)\)/, '代码模式 gutter 必须平移到正文左缘')

// ── 大纲跳转：编辑/代码模式置顶；历史/排版模式也要能跳 ──
const scrollSpy = read('src/hooks/useScrollSpy.ts')
assert.match(scrollSpy, /scrollableAncestor/, '滚动跳转必须有可滚动祖先兜底（排版模式容器未接上时）')
const cm6Facade = read('src/components/editor/facade/cm6/CM6EditorFacade.ts')
assert.match(cm6Facade, /scrollIntoView\(main\.head, \{ y: "start" \}\)/, '代码模式大纲跳转必须把目标行置顶')
const milkdownFacade = read('src/components/editor/facade/milkdown/MilkdownEditorFacade.ts')
assert.match(milkdownFacade, /scroller\.scrollTo\(\{ top: Math\.max\(0, top - 24\)/, '编辑模式大纲跳转必须把目标块置顶')
const outline = read('src/components/sidebar/SidebarOutline.tsx')
assert.match(outline, /appMode === 'history'/, '历史模式也必须走内容模式跳转')
assert.match(outline, /scrollHeadingToTop/, '内容模式必须有直接滚动标题到顶部的兜底')
assert.match(outline, /headingByIndex/, 'id 对不上时必须有按序号定位的兜底')
const historyPanel = read('src/components/panels/HistoryPanel.tsx')
assert.match(historyPanel, /registerOutlineJumper/, '历史面板必须注册大纲跳转')
assert.match(historyPanel, /previewScrollRef/, '历史面板必须能滚动预览到目标标题')

// ── 有序列表序号缩进 ──
assert.match(theme, /\.milkdown ol > li \{[\s\S]{0,160}padding-left: 1\.8em/, '有序列表项必须有左内边距')

// ── 编辑器空白/最后区域点击要接到 .milkdown 滚动容器 ──
assert.match(margin, /closest<HTMLElement>\("\.milkdown"\)/, '点击插件必须识别 .milkdown 滚动容器')
assert.match(margin, /belowLast/, '最后区域下方点击必须由插件接管光标')

console.log('welcome/export/editor fixes ok')

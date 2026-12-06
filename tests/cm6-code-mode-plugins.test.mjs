// tests/cm6-code-mode-plugins.test.mjs
// #138：源码模式（CodeMirror 6）布局优化 —— 补齐代码编辑器专属插件：
// 代码折叠（标题/围栏 + 折叠 gutter）、括号配对高亮、选中项全文高亮，
// 并让 gutter 偏移随折叠 gutter 宽度联动（行号始终贴齐正文列）。
// 静态源码审计，防回归。

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const ext = read('src/components/editor/facade/cm6/cm6-extensions.ts')
const code = read('src/components/editor/CodeEditor.tsx')
const css = read('src/styles/code-editor.css')
const facade = read('src/components/editor/facade/cm6/CM6EditorFacade.ts')

// ── 插件：代码折叠 + 折叠 gutter + 折叠快捷键 ──
assert.match(ext, /codeFolding\(\)/, '必须启用代码折叠（codeFolding）')
assert.match(ext, /foldGutter\(\)/, '必须启用折叠 gutter（foldGutter，可点击折叠/展开）')
assert.match(ext, /\.\.\.foldKeymap/, '必须接入折叠快捷键（Mod-[ / Mod-] / Mod-Alt-[ 全折叠）')
assert.match(ext, /from "@codemirror\/language"/, '折叠/括号来自 @codemirror/language')

// ── 插件：括号配对 + 选中项全文高亮 ──
assert.match(ext, /bracketMatching\(\)/, '必须启用括号配对高亮')
assert.match(ext, /highlightSelectionMatches\(\)/, '必须启用选中项全文高亮')

// ── 布局：gutter 偏移随折叠/行号 gutter 宽度联动（行号不因折叠箭头右移）──
assert.match(code, /\.cm-foldGutter/, 'gutter 偏移必须测量折叠 gutter 宽度')
assert.match(code, /- lineNumW - foldW/, '偏移公式必须动态减行号+折叠 gutter 宽（行号贴齐正文列）')
assert.match(code, /\.cm-lineNumbers/, '行号 gutter 宽度必须动态测量（关行号时不存在→0）')
assert.match(code, /Math\.max\(0, \(w - widthNum\) \/ 2\)/,
  '窄容器（分屏）时正文列左缘必须 clamp 到 96px 内边距（避免 gutter 多左移错位）')
assert.match(code, /contentLeft - lineNumW - foldW/, '偏移必须按正文列左缘减两个 gutter 宽')
assert.match(code, /observe\(gutters\)/, '折叠 gutter 挂载后必须纳入 ResizeObserver 重算偏移')

// ── 样式：折叠箭头 / 括号配对 / 选中高亮 ──
assert.match(css, /\.cm-foldGutter \.cm-gutterElement/, '折叠箭头必须有样式')
assert.match(css, /\.cm-foldGutter \.cm-gutterElement:hover[\s\S]*background:/, '折叠箭头悬停必须有圆角强调')
assert.match(css, /\.cm-foldGutter-open/, '展开箭头样式')
assert.match(css, /\.cm-foldGutter-folded/, '折叠箭头样式')
assert.match(css, /\.cm-matchingBracket/, '配对括号必须有底色/描边')
assert.match(css, /\.cm-nonmatchingBracket/, '失配括号必须有红色警示')
assert.match(css, /\.cm-selectionMatch[\s\S]*outline:/, '选中项高亮必须有描边（边界清晰）')
assert.match(css, /\.cm-activeLineGutter[\s\S]*color:\s*var\(--accent-text/, '当前行行号必须随强调色')

// ── 代码模式专属组件：#138 顶栏（模式标识 + 全部折叠/展开）──
assert.match(code, /code-mode-strip/, '必须渲染代码模式顶栏')
assert.match(code, /Markdown 源码/, '顶栏必须标识源码模式')
assert.match(code, /ri-menu-fold-line/, '顶栏必须有「全部折叠」图标按钮')
assert.match(code, /ri-menu-unfold-line/, '顶栏必须有「全部展开」图标按钮')
assert.match(code, /view\.fold-all/, '折叠按钮必须走 view.fold-all 命令')
assert.match(code, /view\.unfold-all/, '展开按钮必须走 view.unfold-all 命令')

// 折叠/展开必须经门面分派（需要 EditorView，不是纯文档改写）
assert.match(facade, /view\.fold-all[\s\S]*foldAll\(view\)/, 'view.fold-all 必须调用 foldAll(view)')
assert.match(facade, /view\.unfold-all[\s\S]*unfoldAll\(view\)/, 'view.unfold-all 必须调用 unfoldAll(view)')
assert.match(facade, /import \{ foldAll, unfoldAll, toggleFold \} from "@codemirror\/language"/,
  '门面必须从 @codemirror/language 引入折叠命令')

// ── 折叠计数反馈：顶栏显示「N 处已折叠」──
assert.match(code, /foldCount/, '必须跟踪已折叠处数')
assert.match(code, /foldedRanges\(update\.view\.state\)\.between/, '折叠计数必须遍历 foldedRanges')
assert.match(code, /e\.is\(foldEffect\) \|\| e\.is\(unfoldEffect\)/, '折叠计数必须只响应 fold/unfold effect')
assert.match(code, /!foldTouched && !update\.docChanged/, '折叠/编辑都必须重算，纯光标移动不触发')
assert.match(code, /code-mode-strip-count/, '顶栏必须渲染折叠计数徽标')
assert.match(code, /foldCount > 0/, '无折叠时不得显示计数徽标')
assert.match(code, /FOLD_MOD/, '必须定义折叠快捷键修饰键标签')
assert.match(code, /FOLD_MOD.*\? "⌘\+⌥" : "Ctrl\+Shift"/, '修饰键标签必须按平台区分（mac ⌘+⌥ / 其他 Ctrl+Shift）')
assert.match(code, /全部折叠（\$\{FOLD_MOD\}\+Shift\+\[）/, '折叠按钮提示必须含快捷键')
assert.match(code, /全部展开（\$\{FOLD_MOD\}\+Shift\+\]）/, '展开按钮提示必须含快捷键')
assert.match(code, /disabled=\{foldCount === 0\}/, '无折叠时「全部展开」必须置灰')
assert.match(css, /\.code-mode-strip-count[\s\S]*border-radius:\s*999px/, '折叠计数徽标必须是胶囊形')
assert.match(css, /\.code-mode-strip-count[\s\S]*--accent-a15/, '折叠计数徽标必须用强调色')
assert.match(css, /\.code-mode-strip-btn:disabled[\s\S]*opacity:\s*0\.35/, '置灰按钮必须半透明')
assert.match(css, /\.code-mode-strip-btn:disabled[\s\S]*cursor:\s*default/, '置灰按钮不得显示手型光标')

// 顶栏样式：内容列对齐 + 按钮强调色
assert.match(css, /\.code-mode-strip\s*\{/, '顶栏必须有样式')
assert.match(css, /\.code-mode-strip[\s\S]*width:\s*min\(100%,\s*var\(--document-width\)\)/,
  '顶栏必须与正文列同宽对齐')
assert.match(css, /\.code-mode-strip-btn:hover[\s\S]*background:/, '顶栏按钮悬停必须有强调色')
assert.match(css, /\.code-editor-shell \.scroll-rail\.scroll-rail--preview[\s\S]*top:\s*calc\(36px \+ 10px\)/,
  '导航 rail 必须下移到顶栏之下，不重叠折叠按钮')
assert.match(css, /\.cm-scroller[\s\S]*scrollbar-width:\s*thin/, '代码编辑器滚动条必须有 Firefox 宽度主题')
assert.match(css, /\.cm-scroller[\s\S]*scrollbar-color:\s*var\(--border-default\)/, '代码编辑器滚动条必须有 Firefox 颜色主题')

console.log('cm6 code-mode plugins ok')

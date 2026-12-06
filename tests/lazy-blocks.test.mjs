import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── P0：大文档懒渲染块 ──
// 超过 LAZY_BLOCKS_THRESHOLD 的文档，正文每个块都建 DOM 拖垮首开/滚动。
// 方案：ProseMirror 插件在 view.dom 上打 .lz-lazy-blocks 类（由 drawsLazily
// 门控、keepsDrawingLazily 迟滞），CSS 对 .ProseMirror > * 用 content-visibility: auto，
// 浏览器原生只画视口附近的块、远处只留占位高度——不改 PM 模型/选区/序列化。
const plugin = read('src/additional/milkdown/lzeditor/editor/lazy-blocks-plugin.ts')
const css = read('src/additional/milkdown/lzeditor/editor/milkdown-theme.css')
const extensions = read('src/additional/milkdown/lzeditor/editor/editor-extensions.ts')
const largeDoc = read('src/additional/milkdown/lzeditor/editor/large-doc.ts')

assert.match(plugin, /lazyBlocksPlugin/, '必须导出 lazyBlocksPlugin')
assert.match(plugin, /LAZY_BLOCKS_CLASS = ['\"]lz-lazy-blocks['\"]/, '门控类名必须固定')
assert.match(plugin, /drawsLazily\(state\.doc\)/, 'init 必须按 drawsLazily 门控')
assert.match(plugin, /value \|\| keepsDrawingLazily\(state\.doc\)/, '开着时按 keepsDrawingLazily 迟滞（不来回切换）')
assert.match(plugin, /classList\.toggle\(LAZY_BLOCKS_CLASS, on\)/, '必须把类打到 view.dom')
assert.match(plugin, /view\.dom\.parentElement\?\.classList/, '行号栏兄弟容器必须同步类')

assert.match(extensions, /\.use\(lazyBlocksPlugin\)/, '插件必须注册进编辑器扩展')
assert.match(extensions, /import \{ lazyBlocksPlugin \} from "\.\/lazy-blocks-plugin"/, '插件导入必须存在')

// CSS：content-visibility 只作用于 .lz-lazy-blocks 下的顶层块，且给出占位高度
assert.match(css, /\.lz-lazy-blocks \.ProseMirror > \* \{[\s\S]*?content-visibility: auto/, '门控类下顶层块必须 content-visibility: auto')
assert.match(css, /contain-intrinsic-size: auto/, '占位高度必须用 contain-intrinsic-size（滚动条稳定）')
assert.match(css, /@media print[\s\S]*?content-visibility: visible/, '打印必须强制可见（否则打印件缺页）')

// 阈值语义：drawsLazily > 150k、keepsDrawingLazily > 135k（九成迟滞）
assert.match(largeDoc, /LAZY_BLOCKS_THRESHOLD = 150_000/, '懒渲染阈值必须是 150k')
assert.match(largeDoc, /LAZY_BLOCKS_THRESHOLD \* 0\.9/, '迟滞必须是阈值九成')

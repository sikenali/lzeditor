import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, relative } from 'node:path'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// 被禁引用的字面串用拼接构造：不让这些名字作为字面量出现在测试文件里
// （否则「grep CLEAN」会误报残留）。
const YELI_NS = ['vendor/', 'yeli'].join('')

const facade = read('src/components/editor/facade/EditorFacade.ts')
const registry = read('src/components/editor/facade/registry.ts')
const app = read('src/App.tsx')
const codeEditor = read('src/components/editor/CodeEditor.tsx')
const cm6Facade = read('src/components/editor/facade/cm6/CM6EditorFacade.ts')

// ── 唯一入口：CM6 源码编辑器注册 neutral facade ──
assert.match(registry, /registerEditorFacade/, '必须提供全局注册入口')
assert.match(registry, /getEditorFacade/, '必须能取到当前 facade')
assert.doesNotMatch(registry, /Yeli/, 'registry 不得再引用 yeli')
assert.match(codeEditor, /registerEditorFacade\(facade\)/, 'CodeEditor 挂载时必须注册 facade')
assert.match(codeEditor, /createCM6EditorFacade/, 'CodeEditor 必须经 createCM6EditorFacade 构建')
assert.doesNotMatch(codeEditor, new RegExp(YELI_NS), 'CodeEditor 不能引用 yeli vendor')

// ── App 挂载编辑器：edit（Milkdown 默认）/ code（CM6 源码）并存切换 ──
assert.match(app, /<CodeEditor md=\{editorMd\}/, 'code 模式挂 CodeEditor（CM6 源码）')
assert.match(app, /<MilkdownEditor md=\{editorMd\}/, 'edit（默认）模式挂 Milkdown WYSIWYG')
assert.doesNotMatch(app, /<YeliEditor|<CM6Editor|<LZEditor/, 'App 不再引用任何旧编辑器')

// ── EditorFacade 契约：写入路径全部走 typed 事务 ──
assert.match(facade, /setText\(markdown: string\): void/, 'facade 必须暴露 setText')
assert.match(facade, /getText\(\): string/, 'facade 必须暴露 getText')
assert.match(facade, /replaceRange\(from: number, to: number, text: string\): void/, 'facade 必须暴露 replaceRange')
assert.match(facade, /insertText\(/, 'facade 必须暴露 insertText')
assert.match(facade, /getSelection\(\): FacadeSelection \| null/, 'facade 必须暴露 getSelection')
assert.match(facade, /setSelection\(from: number, to: number\): void/, 'facade 必须暴露 setSelection')

// ── 查找/替换重接到 facade：匹配遍历 + findNext/findPrev + 替换 ──
assert.match(facade, /searchMatches\(options: SearchQueryOptions\): number/, 'facade 必须实现匹配遍历')
assert.match(facade, /findNext\(\): boolean/, 'facade 必须实现下一处')
assert.match(facade, /findPrev\(\): boolean/, 'facade 必须实现上一处')
assert.match(facade, /replaceCurrent\(text: string\): number/, 'facade 必须实现替换当前')
assert.match(facade, /replaceAll\(text: string\): number/, 'facade 必须实现全部替换')

// ── 表格上下文：源码恒 null；WYSIWYG 返回真实上下文（TableContext | null） ──
assert.match(facade, /getTableContext\(\): TableContext \| null/, 'getTableContext 必须 TableContext | null')

// ── CM6 facade 必须绑定 EditorView 并路由命令/搜索 ──
assert.match(cm6Facade, /from ['"]@codemirror\/view['"]/, 'CM6 facade 必须绑定 @codemirror/view')
assert.match(cm6Facade, /applyEditorCommand/, 'execCommand 必须经命令映射路由')
assert.match(cm6Facade, /createSearchSession/, '搜索必须委托 search session')

// ── TipTap / yeli 必须彻底下线，主 src 与 additional 都不许引用 ──
// Milkdown 现在是默认编辑器（edit 模式），主 src 与 src/additional 都允许
// Milkdown/ProseMirror；只禁 TipTap / yeli vendor。
const walk = (dir) => {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx|mjs|css)$/.test(name)) out.push(full)
  }
  return out
}
const banned = walk('src').filter((f) => {
  const src = readFileSync(f, 'utf8')
  // TipTap / yeli 彻底下线：主 src 与 src/additional 都不许引用。
  // Milkdown/ProseMirror/useEditor 现在是默认编辑器，允许。
  return /@tiptap|@memfoldai/.test(src) || src.includes(YELI_NS)
})
assert.deepStrictEqual(
  banned.map((f) => relative(process.cwd(), f)),
  [],
  '主 src 与 additional 都不应再依赖 TipTap / yeli vendor（Milkdown 已是默认编辑器）',
)

// ── 并存模式：Milkdown（edit 默认）+ CM6（code）点击切换，切换保真 ──
assert.match(app, /if \(appMode === 'code'\) \{[\s\S]*?<CodeEditor/, 'code 模式挂 CM6 源码编辑器')
assert.match(app, /return <MilkdownEditor md=\{editorMd\}/, 'edit（默认）模式挂 Milkdown WYSIWYG')
assert.doesNotMatch(app, /lzeditorPreview/, 'App 不再挂 lzeditorPreview（WYSIWYG 已改为可编辑）')
const previewShell = read('src/additional/milkdown/lzeditorPreview.tsx')
assert.match(previewShell, /SplitPreview/, 'lzeditorPreview 必须渲染 SplitPreview')
assert.match(previewShell, /filePath=\{null\}/, '预览无磁盘（filePath=null）')
assert.match(previewShell, /data-theme/, '外壳必须镜像 data-theme（亮/暗随应用主题）')
const vendoredPreview = read('src/additional/milkdown/lzeditor/editor/modes/SplitPreview.tsx')
assert.match(vendoredPreview, /withEditorCore\(/, 'SplitPreview 必须委托 withEditorCore 安装插件链')
assert.match(vendoredPreview, /preview:\s*true/, 'SplitPreview 必须为 preview:true（只读、语法全绘）')
assert.equal(existsSync('src/additional/milkdown/MilkdownEditor.tsx'), false, 'src/additional 下无 MilkdownEditor.tsx（可编辑版在 src/components/editor）')
assert.equal(existsSync('src/additional/milkdown/lzeditor/editor/editor-factory.ts'), false, 'editor-factory.ts 必须删除')
const reducedPresets = read('src/additional/milkdown/lzeditor/editor/markdown/reduced-presets.ts')
assert.match(reducedPresets, /@milkdown\/kit\/preset\/commonmark/, 'Milkdown 必须用 CommonMark 预设')
assert.match(reducedPresets, /@milkdown\/kit\/preset\/gfm/, 'Milkdown 必须用 GFM 预设')
const editorChain = read('src/additional/milkdown/lzeditor/editor/editor-extensions.ts')
assert.match(editorChain, /\.use\(listener\)/, 'Milkdown 必须监听 markdown 变更（listener 装在链上）')
const editorStore = read('src/store/editorStore.ts')
assert.doesNotMatch(editorStore, /wysiwyg/, 'editorStore 不得再保存 wysiwyg 开关（改用 appMode）')
const milkdownEditor = read('src/components/editor/MilkdownEditor.tsx')
assert.match(milkdownEditor, /registerEditorFacade\(facade\)/, 'MilkdownEditor 挂载时必须注册 facade（模式感知）')
assert.match(milkdownEditor, /createMilkdownEditorFacade/, 'MilkdownEditor 必须经 createMilkdownEditorFacade 构建')
assert.match(editorStore, /getEditorFacade\(\)\?\.getText\(\)/, 'setAppMode 切换前必须 flush 当前 facade 文本（保真）')

// ── CM6 依赖已在 package.json ──
const pkg = JSON.parse(read('package.json'))
for (const dep of ['@codemirror/state', '@codemirror/view', '@codemirror/commands', '@codemirror/lang-markdown', '@lezer/markdown']) {
  assert.ok(pkg.dependencies[dep], `package.json 必须含 ${dep}`)
}
assert.ok(!pkg.dependencies['@heroicons/react'], '@heroicons/react 只被 yeli 用，必须移除')
assert.ok(!pkg.dependencies['yaml'], 'yaml 只被 yeli 用，必须移除')

console.log('cm6 core boundary ok')

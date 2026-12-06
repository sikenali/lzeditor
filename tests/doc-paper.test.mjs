import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// G13 编辑器纸面 + G14 WYSIWYG contentWidth 接线
const themes = read('src/styles/themes.ts')
const milkdown = read('src/additional/milkdown/milkdown.css')
const milk = read('src/components/editor/MilkdownEditor.tsx')

assert.match(themes, /'--doc-bg':\s*'#faf6ee'/, 'parchment 纸面必须羊皮纸 #faf6ee（G13）')
assert.match(themes, /'--doc-bg':\s*'#1C1C1F'/, 'dark 纸面必须 #1C1C1F（G13）')
assert.match(milkdown, /\.lzeditor-editor-shell \.milkdown\s*\{[^}]*background:\s*var\(--doc-bg\)/, '纸面必须涂 var(--doc-bg)（G13）')
assert.match(milk, /setProperty\("--document-width"/, 'MilkdownEditor 必须接线 contentWidth → --document-width（G14）')
// 级联感知（G13 修订）：vendored content-themes.css 的 [data-content-theme=…]
// 只认 shell 上的 data-theme 或 OS prefers-color-scheme。壳必须镜像 app data-theme，
// 纸面（亮/暗）才跟 app 主题而非 OS。内容主题 feature 让 --doc-bg 完全由
// content-themes.css 控制（lzeditor 暗纸 #1f1b16），壳不再内联钉死 --doc-bg——
// 内联钉死会压过 [data-content-theme=…] 块，导致切换内容主题时背景不变（bug）。
assert.match(milk, /setAttribute\("data-theme"/, 'MilkdownEditor 壳必须镜像 app data-theme，纸面才跟 app 主题（G13）')
assert.doesNotMatch(milk, /setProperty\("--doc-bg"/, 'MilkdownEditor 壳不得内联钉死 --doc-bg（内容主题 feature：暗纸取 content-themes.css 的 #1f1b16）')
const themesCss = read('src/additional/milkdown/lzeditor/theme/content-themes.css')
assert.match(
  themesCss,
  /\[data-theme="dark"\]\[data-content-theme="paper"\]\s*\{[^}]*--doc-bg:\s*#26211a/,
  '暗色纸面必须由 content-themes.css 提供（lzeditor #26211a，G13 修订）',
)

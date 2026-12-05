import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// #147：底部查找图标的 hover 与其它页脚按钮一致（随强调色），
// 查找窗口与侧边栏同款表面：直角、无边框、底色随内容主题，关闭按钮不再有原生 title。
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const layout = read('src/styles/layout.css')
const panels = read('src/styles/panels.css')
const footer = read('src/components/layout/Footer.tsx')
const search = read('src/components/panels/SearchPanel.tsx')

assert.match(
  layout,
  /\.statusbar-action:hover\s*\{[^}]*background:\s*var\(--color-primary\)[^}]*color:\s*var\(--color-on-primary\)/,
  '查找图标 hover 必须随强调色显示（与大纲/即时预览/排版预览一致）'
)

assert.match(
  panels,
  /\.search-panel-inner\s*\{[\s\S]*?background:\s*var\(--doc-bg/,
  '查找窗口底色必须随内容主题 --doc-bg'
)
assert.match(
  panels,
  /\.search-panel-inner\s*\{[\s\S]*?border:\s*none/,
  '查找窗口必须无边框（与侧边栏/即时预览一致）'
)
assert.match(
  panels,
  /\.search-panel-inner\s*\{[\s\S]*?border-radius:\s*0\s*;/,
  '查找窗口必须是直角（不显示圆角）'
)
assert.doesNotMatch(panels, /border-radius:\s*8px\s+8px\s+0\s+0/, '查找窗口不得再用顶部圆角')

assert.match(footer, /data-title="排版预览"/, '页脚 hover 文字必须改为「排版预览」')
assert.doesNotMatch(footer, /data-title="样式预览"/, '页脚不得再显示「样式预览」')
assert.doesNotMatch(search, /title="关闭"/, '查找窗口关闭按钮不得再有原生 title 文字')
assert.match(search, /search-panel-close[^>]*aria-label="关闭"/, '关闭按钮保留可访问名')

console.log('search/footer surface ok')

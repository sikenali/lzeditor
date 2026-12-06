import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// DESIGN.md §2.3.3/2.3.4 顶栏标签按钮：hover → --color-bg-secondary + translateY(-1px)；
// 激活 → --color-primary-soft + 主色 600。lzeditor .toolbar-btn 当前 hover 无底色无位移
// （background: transparent），激活用灰底 rgba(0,0,0,0.08) 非 primary-soft，违背规范。
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const css = read('src/styles/layout.css')

// ── #144：hover 不再用胶囊背景，只把图标/文字改为强调色 ──
assert.match(css, /\.toolbar-btn:hover[^}]*\.toolbar-icon[^}]*var\(--accent-text/, 'hover 图标必须强调色（#144）')
assert.match(css, /\.toolbar-btn:hover[^}]*\.toolbar-label[^}]*var\(--accent-text/, 'hover 标签必须强调色（#144）')
// hover 不得再出现强调色胶囊背景
const hoverBefore = css.match(/\.toolbar-btn:hover[^{]*::before\s*\{[^}]*\}/)?.[0] || ''
assert.ok(!hoverBefore.includes('var(--color-primary)'), 'hover 不得有强调色胶囊背景（#144）')
// #123：rail hover 仅图标变强调色，选中态保留胶囊底
assert.match(css, /\.rail-btn:hover[^}]*var\(--accent-text/, '.rail-btn:hover 图标必须强调色（#123）')
assert.match(css, /\.rail-btn\.active[^}]*var\(--color-on-primary\)/, '.rail-btn.active 文字必须 --color-on-primary（#67）')
// #65：rail 内子菜单层级高于 hover 气泡（UiTip），不被盖住
assert.match(css, /\.rail-nav\s+\.toolbar-submenu[^}]*z-index:\s*9999/, 'rail 子菜单 z-index 必须高于 tooltip（#65）')

// ── .toolbar-btn.active 必须用 --color-primary-soft（非灰底）──
const active = css.match(/\.toolbar-btn\.active\s*\{[^}]*\}/)?.[0] || ''
assert.ok(!active.includes('rgba(0,0,0,0.08)'), '.toolbar-btn.active 不得用灰底 rgba(0,0,0,0.08)（须 primary-soft）')
assert.match(css, /\.toolbar-btn\.active[^}]*var\(--color-primary-soft\)/, '.toolbar-btn.active 必须用 --color-primary-soft')

console.log('toolbar button design ok')

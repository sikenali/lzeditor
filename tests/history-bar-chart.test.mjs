import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const panels = read('src/styles/panels.css')
const history = read('src/components/panels/HistoryPanel.tsx')

/** 取某选择器「全部」规则块（panels.css 有旧/新两套 history 样式，须定位 live 规则）。
 *  锚定在行首：`[data-theme="dark"] .history-bar...` 因前缀在同一行不会被误匹配。 */
const blocks = (css, selector) => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp('(?:^|\\n)\\s*' + esc + '\\s*\\{[^}]*\\}', 'g')
  return [...css.matchAll(re)].map((m) => m[0].trim())
}
/** 取 live（非深色覆写）的最后一条规则块。 */
const last = (css, selector) => blocks(css, selector).filter((b) => !b.startsWith('[data-theme')).at(-1) || ''

// ── 历史柱状图：宽度加宽约 1/3，高度按索引确定性错落（每条都不同） ──

// 柱宽：live .history-bar 收窄到 26px，底座 100% 填充（不能留白缝）。
const barLive = blocks(panels, '.history-bar').filter((b) => b.includes('width: 26px') || b.includes('flex: 0 0 auto')).at(-1) || ''
assert.match(barLive, /width:\s*26px/, '.history-bar live 柱宽必须收窄到 26px')
assert.ok(!barLive.includes('max-width: 10px'), '.history-bar live 不得再压到 10px')

const barActiveBody = last(panels, '.history-bar.active .history-bar-body')
assert.match(barActiveBody, /width:\s*100%/, '.history-bar.active .history-bar-body live 必须 width:100%（与普通柱同宽）')

// 柱高：索引确定性错落（步长 37 与 60 互素，保证每条高度不同），不再是一排等高柱。
assert.match(
  history,
  /const barH = 12 \+ \(\(i \* 37 \+ barSeed\) % 60\)/,
  'HistoryPanel 柱高必须按稳定随机种子错落（12 + (i*37+barSeed)%60）',
)
assert.match(history, /barSeed/, 'HistoryPanel 必须有稳定的随机种子（重渲染不跳）')

// 柱体底座必须 100% 填充（之前 30px 会在 34px 柱体右侧留下一条白缝）
const baseLive = last(panels, '.history-bar-base')
assert.match(baseLive, /width:\s*100%/, '.history-bar-base 必须 100% 填充，不能留白缝')

// 柱体容器 live 允许 8px 最小高度（防被旧 4px 压制）
const bodyLive = blocks(panels, '.history-bar-body').filter((b) => b.includes('min-height')).at(-1) || ''
assert.match(bodyLive, /min-height:\s*8px/, '.history-bar-body live 最小高度必须 8px')

console.log('history bar chart ok')

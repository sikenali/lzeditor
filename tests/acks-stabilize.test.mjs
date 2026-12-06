import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL(`../src/vendor/acks/engine/${p}`, import.meta.url), 'utf8')
eval(read('theme-core.js')); eval(read('theme-revision.js'))
const MD = globalThis.MD
// facade 管线 = reStabilizeContrast(MD.stabilizeTheme(copy))；测试环境无法 import acks-themes.ts
// （import.meta.glob + PNG/`?raw` 资产 import 为 Vite 专有），故直接 import 纯模块 acks-stabilize.ts 验证。
const { normalizeForRender, reStabilizeContrast } = await import('../src/styles/acks-stabilize.ts')
// 深底：覆盖 bg 为深色后经 reStabilizeContrast，正文/强调相对最终 bg 可读（对比度 >= 4.5）
const base = MD.THEMES['graphite']
const deep = reStabilizeContrast(MD.stabilizeTheme({ ...base, bg: '#0d1117' }))
assert.ok(MD.contrast(deep.text, deep.bg) >= 4.5, `深底文字对比度 ${MD.contrast(deep.text, deep.bg)}`)
assert.ok(MD.contrast(deep.emphasis, deep.bg) >= 4.5, `深底强调对比度 ${MD.contrast(deep.emphasis, deep.bg)}`)
// 产品真实深底（randomOverrides/底色 dark 会产出 #1d2129）同样可读
const prod = reStabilizeContrast(MD.stabilizeTheme({ ...base, bg: '#1d2129' }))
assert.ok(MD.contrast(prod.text, prod.bg) >= 4.5, `产品深底文字对比度 ${MD.contrast(prod.text, prod.bg)}`)
// 荧光笔深底：markText 相对 markBg 可读（引擎 stabilize 已正确处理 markBg）
const m2 = MD.stabilizeTheme({ ...base, markBg: '#1a1a1a' })
assert.ok(MD.contrast(m2.markText, m2.markBg) >= 3)
// 浅底无回归：reStabilizeContrast 不损伤已可读的浅色正文
const light = reStabilizeContrast(MD.stabilizeTheme({ ...base, bg: '#ffffff' }))
assert.ok(MD.contrast(light.text, light.bg) >= 4.5)
// 不改共享基主题（副本语义）
assert.ok(MD.contrast(base.text, base.bg) >= 4.5)
assert.notEqual(base.bg, '#0d1117')
// C1：emphasis 语义模式 'accent' 需解析为具体色值（不得落入 readingColor 固定回退 #253044）
for (const id of ['graphite', 'gold']) {
  const acc = reStabilizeContrast(MD.stabilizeTheme(normalizeForRender({ ...MD.THEMES[id], emphasis: 'accent' }, { emphasis: 'accent' })))
  assert.match(acc.emphasis, /^#[0-9a-fA-F]{6}$/, `${id} emphasis accent 应为 hex 色值，实际 ${acc.emphasis}`)
  assert.notEqual(acc.emphasis, 'accent')
  assert.notEqual(acc.emphasis, '#253044', `${id} emphasis accent 不应等于固定回退色`)
  const bod = reStabilizeContrast(MD.stabilizeTheme(normalizeForRender({ ...MD.THEMES[id], emphasis: 'body' }, { emphasis: 'body' })))
  assert.match(bod.emphasis, /^#[0-9a-fA-F]{6}$/, `${id} emphasis body 应为 hex 色值，实际 ${bod.emphasis}`)
  assert.ok(MD.contrast(bod.emphasis, bod.bg) >= 4.5, `${id} 正文色 emphasis 相对 bg 对比度 ${MD.contrast(bod.emphasis, bod.bg)}`)
}
// C2：深底 bg 覆盖时 zebra 需随 bg 重算（引擎 make() 公式 mix(bg, accent, 0.028)），表格斑马行可读
const c2 = reStabilizeContrast(MD.stabilizeTheme(normalizeForRender({ ...MD.THEMES.graphite, bg: '#1d2129' }, { bg: '#1d2129' })))
assert.ok(MD.contrast(c2.text, c2.zebra) >= 4.5, `深底 zebra 对比度 ${MD.contrast(c2.text, c2.zebra)}（zebra=${c2.zebra}）`)
assert.ok(MD.contrast(c2.text, c2.bg) >= 4.5, `深底 bg 对比度 ${MD.contrast(c2.text, c2.bg)}`)
// 无 bg 覆盖时不动目录主题精选 zebra（catalog zebra 保持原值）
const zNoOv = reStabilizeContrast(MD.stabilizeTheme(normalizeForRender({ ...MD.THEMES.graphite }, {})))
assert.equal(zNoOv.zebra, MD.THEMES.graphite.zebra, '无 bg 覆盖时 zebra 应保持不变')

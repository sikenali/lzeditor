import assert from 'node:assert/strict'
import {
  AcksThemeOverrides, QUOTE_STYLE_OPTIONS, HEADING_STYLE_OPTIONS, EMPHASIS_OPTIONS,
  HIGHLIGHT_OPTIONS, DIVIDER_STYLE_OPTIONS, CODE_BLOCK_OPTIONS, RADIUS_OPTIONS,
  THEME_COLOR_PALETTE, BG_MODE_OPTIONS, randomOverrides,
  QuoteStyle, H1Style, HeadingMark, DividerStyle,
} from '../src/styles/acks-overrides.ts'
const QUOTE = new Set(['leftbar','card','box','plain'])
const H1 = new Set(['center','left'])
const HM = new Set(['bar','plain','underline','dot','band','pill'])
const DIV = new Set(['dashed','solid','ornament','dots','wave'])
// 选项域全部合法
for (const o of QUOTE_STYLE_OPTIONS) assert.ok(QUOTE.has(o.id), `quote ${o.id}`)
for (const o of HEADING_STYLE_OPTIONS) { if (o.h1Style) assert.ok(H1.has(o.h1Style)); if (o.headingMark) assert.ok(HM.has(o.headingMark)) }
for (const o of DIVIDER_STYLE_OPTIONS) assert.ok(DIV.has(o.id), `divider ${o.id}`)
assert.deepEqual(RADIUS_OPTIONS, [0,2,4,6,8,12,16])
assert.equal(THEME_COLOR_PALETTE.length, 14)
assert.equal(BG_MODE_OPTIONS.map(x=>x.id).sort().join(','), 'dark,light,paper')
// 随机只产合法域
for (let i=0;i<200;i++) {
  const r = randomOverrides()
  if (r.quoteStyle) assert.ok(QUOTE.has(r.quoteStyle))
  if (r.h1Style) assert.ok(H1.has(r.h1Style))
  if (r.headingMark) assert.ok(HM.has(r.headingMark))
  if (r.dividerStyle) assert.ok(DIV.has(r.dividerStyle))
  if (r.radius != null) assert.ok(RADIUS_OPTIONS.includes(r.radius))
  if (r.accent) assert.ok(/^#[0-9a-fA-F]{6}$/.test(r.accent))
  if (r.bg) assert.ok(/^#[0-9a-fA-F]{6}$/.test(r.bg))
}

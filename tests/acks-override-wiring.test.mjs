import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const src = readFileSync(new URL('../src/styles/acks-themes.ts', import.meta.url), 'utf8')
assert.match(src, /overrides\?: AcksThemeOverrides/, 'renderAcksArticle 需可选 AcksThemeOverrides 第 4 参')
assert.match(src, /import.*AcksThemeOverrides/, '需 import AcksThemeOverrides')
assert.match(src, /stabilizeTheme/, '合并后需调用 MD.stabilizeTheme 再稳定对比度')
assert.match(src, /\{ \.\.\.t, \.\.\.overrides \}|\.\.\.overrides/, '需以覆盖合并进主题对象')

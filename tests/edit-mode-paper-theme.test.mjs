import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/**
 * 编辑模式（WYSIWYG Milkdown）用 lzeditor 暖纸张渲染（paper 主题），正文用无衬线 Inter。
 *
 * 用户反馈：「编辑模式的样式貌似不是很好看，lzeditor 的 md 显示好看」——
 * lzeditor 的标志外观是暖奶油底 + 大行距。当前编辑模式硬编码
 * data-content-theme="slate"（冷色）。本测试钉死：
 * 1) MilkdownEditor 用 paper 主题（不用 slate）；
 * 2) content-themes.css 的 paper 主题含 .milkdown 无衬线 Inter 字体规则
 *    （--doc-font 的 var() 链在 lzeditor 里不可靠，需显式兜底）。
 * 用户拍板（字体系统 Inter/Space Grotesk/JetBrains Mono）：paper 正文由衬线改无衬线 Inter。
 */
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('编辑模式默认用 paper 主题（lzeditor 暖纸张）而非 slate', () => {
  const milkdown = read('src/components/editor/MilkdownEditor.tsx')
  const store = read('src/store/settingsStore.ts')
  assert.match(
    milkdown,
    /data-content-theme=\{contentTheme\}/,
    '编辑区必须动态读 contentTheme 设置（内容主题 feature）',
  )
  assert.match(
    milkdown,
    /s\.contentTheme \|\| 'paper'/,
    'contentTheme 缺失时必须回退 paper（默认 lzeditor 暖纸张渲染）',
  )
  assert.match(store, /contentTheme:\s*'paper'/, 'DEFAULT_SETTINGS 默认内容主题必须 paper（非 slate）')
  assert.doesNotMatch(milkdown, /data-content-theme="slate"/, '编辑模式不应硬编码 slate 主题')
})

test('paper 主题的 .milkdown 有无衬线 Inter 字体兜底规则（--doc-font 链不可靠）', () => {
  const themes = read('src/additional/milkdown/lzeditor/theme/content-themes.css')
  assert.match(
    themes,
    /\.lzeditor-editor-shell\[data-content-theme="paper"\] \.milkdown\s*\{[^}]*font-family:[^}]*sans/i,
    'paper 主题应给 .milkdown 设置无衬线 Inter font-family（含 sans 兜底）',
  )
})

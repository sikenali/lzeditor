import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('装配不含被剔特性且走 noDiskImages', () => {
  const src = readFileSync('src/additional/milkdown/lzeditor/editor/editor-extensions.ts', 'utf8')
  for (const sym of ['createTypewriterPlugin','zenFocusPlugin','createNoteEmbedPlugin','createObsidianEmbedPreviewPlugin','withLazyBlockViews']) {
    assert.equal(src.includes(sym), false, `装配不得再引用 ${sym}`)
  }
  // 懒渲染块走 content-visibility 插件（lazyBlocksPlugin，见 lazy-blocks.test.mjs）；
  // 旧的 withLazyBlockViews 手工虚拟化仍被剔除。插件本身允许保留。
  assert.ok(src.includes('lazyBlocksPlugin'))
  assert.ok(src.includes('noDiskImages'))
})

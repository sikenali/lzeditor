import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── P0 配额：正文 lzeditor-doc-{id} 只存 md，html 按需重算 ──
// 与历史版本同因（versionPersistence 已只存 md）：正文里双份 md+html 会把
// localStorage 配额撑爆，非 readme 文档一律只落 md。
const docSource = read('src/utils/docSource.ts')
assert.match(docSource, /saveDocBody/, '必须导出 saveDocBody 统一落盘正文')
assert.match(docSource, /id === 'readme'/, 'saveDocBody 必须区分 readme')
assert.match(docSource, /html: html \?\? ''/, 'readme 分支保留 html（往返兜底）')
assert.match(docSource, /: \{ md, savedAt/, '非 readme 分支只存 md')
assert.match(docSource, /safeSetItem\(`lzeditor-doc-\$\{id\}`/, '落盘必须走 safeSetItem（配额失败可见提示）')

// 所有写入口必须走 saveDocBody，不得再直接拼 { md, html, savedAt } 落盘。
const app = read('src/App.tsx')
const bridge = read('src/hooks/useElectronBridge.ts')
const docImport = read('src/utils/docImport.ts')
for (const [name, src] of [['App.tsx', app], ['useElectronBridge.ts', bridge], ['docImport.ts', docImport]]) {
  assert.match(src, /saveDocBody\(/, `${name} 必须经 saveDocBody 落盘正文`)
  assert.doesNotMatch(src, /safeSetItem\(`lzeditor-doc-/, `${name} 不得直接 safeSetItem 落盘正文`)
  assert.doesNotMatch(src, /JSON\.stringify\(\{ md, html, savedAt/, `${name} 不得拼 {md,html,savedAt} 落盘`)
}

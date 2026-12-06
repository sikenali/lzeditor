import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const f = read('src/components/editor/facade/cm6/CM6EditorFacade.ts')

// ── the facade must be CM6-backed and expose the full contract ──
assert.match(f, /from ['"]@codemirror\/view['"]/, 'must import from @codemirror/view')
assert.match(f, /EditorView/, 'must bind a CM6 EditorView')
assert.match(f, /getText/, 'must expose getText')
assert.match(f, /replaceRange/, 'must expose replaceRange')
assert.match(f, /getTableContext\(\): TableContext \| null/, 'must expose getTableContext (source table parsing)')
assert.match(f, /parseTableAt\(getDoc\(\)/, 'source-mode table context must parse the markdown table')
assert.match(f, /getRevision/, 'must expose getRevision')
assert.match(f, /createCM6EditorFacade/, 'must export the factory')
assert.match(f, /applyEditorCommand/, 'must route execCommand through the command mapping')
assert.match(f, /createSearchSession/, 'must delegate search to the search session')

// ── source-mode: table context parses the source table, no yeli store leak ──
assert.doesNotMatch(f, /getDocumentStore/, 'no yeli getDocumentStore')

console.log('cm6 facade ok')

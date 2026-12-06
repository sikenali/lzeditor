import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { applyTableOp, parseTableAt } from '../src/utils/markdownTable.ts'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const source = '| A | B |\n| --- | --- |\n| C | D |\n| E | F |'
const cursor = source.indexOf('C')
const parsed = parseTableAt(source, cursor)
assert.ok(parsed, '光标在表格内必须解析到表格')
assert.equal(parsed.rows.length, 3, '应解析出表头 + 2 条数据行')
assert.equal(parsed.delimiter.length, 2, '分隔行应有 2 列')
assert.equal(parsed.rowIndex, 1, '光标应在第一条数据行')
assert.equal(parsed.colIndex, 0, '光标应在第一列')

const toggle = applyTableOp(source, cursor, 'toggle-header-row')
assert.equal(toggle.text, '| C | D |\n| --- | --- |\n| A | B |\n| E | F |', '切换标题行应把表头与第一条数据行对调')

const colRight = applyTableOp(source, cursor, 'insert-column-right')
assert.equal(colRight.text, '| A |  | B |\n| --- | --- | --- |\n| C |  | D |\n| E |  | F |', '右侧插列应插入空列')

const colLeft = applyTableOp(source, cursor, 'insert-column-left')
assert.equal(colLeft.text, '|  | A | B |\n| --- | --- | --- |\n|  | C | D |\n|  | E | F |', '左侧插列应在光标列前插入空列')

const delCol = applyTableOp(source, cursor, 'delete-column')
assert.equal(delCol.text, '| B |\n| --- |\n| D |\n| F |', '删除列应删掉光标所在列')

const insertRow = applyTableOp(source, cursor, 'insert-row-below')
assert.equal(insertRow.text, '| A | B |\n| --- | --- |\n| C | D |\n|  |  |\n| E | F |', '下方插行应在当前数据行后插入空行')

const delRow = applyTableOp(source, cursor, 'delete-row')
assert.equal(delRow.text, '| A | B |\n| --- | --- |\n| E | F |', '删除行应删掉光标所在数据行')

const delTable = applyTableOp(source, cursor, 'delete-table')
assert.equal(delTable.text, '', '删除表格应删掉整块源码')

assert.equal(parseTableAt('普通段落\n没有表格', 2), null, '不在表格内应返回 null')
assert.equal(applyTableOp('普通段落', 0, 'delete-row'), null, '非表格操作应返回 null')

// ── 两种编辑器与菜单接线 ──
const cm6Facade = read('src/components/editor/facade/cm6/CM6EditorFacade.ts')
assert.match(cm6Facade, /parseTableAt\(getDoc\(\)/, '代码模式 getTableContext 必须解析源码表格')
const cm6Commands = read('src/components/editor/facade/cm6/cm6-commands.ts')
assert.match(cm6Commands, /applyTableOp/, '代码模式表格命令必须走源码表格操作')
const milkdown = read('src/components/editor/facade/milkdown/MilkdownEditorFacade.ts')
assert.match(milkdown, /function toggleHeaderRow/, '编辑模式必须实现切换标题行')
assert.match(milkdown, /function deleteTable/, '编辑模式必须实现删除表格')
assert.match(milkdown, /table\.toggle-header-row/, '编辑模式必须分发切换标题行命令')
assert.match(milkdown, /table\.delete-table/, '编辑模式必须分发删除表格命令')
const actions = read('src/components/layout/editorActions.tsx')
assert.match(actions, /headerRow: 'table\.toggle-header-row'/, '菜单必须映射切换标题行')
assert.match(actions, /delete: 'table\.delete-table'/, '菜单必须映射删除表格')

console.log('markdown table ops ok')

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildTableMd } from '../src/utils/tableMd.ts'

// 有标题表格：首行表头 + 分隔行 + 正文行
const withHeader = buildTableMd(3, 2, [['A', 'B'], ['1', '2']], true)
assert.ok(withHeader.includes('| --- | --- |'), '有标题表格必须含 GFM 分隔行')
assert.ok(withHeader.startsWith('| A | B |'), '有标题表格首行为表头')

// 无标题表格：虽然 GFM 把首行当表头，但必须含分隔行，否则整块退化成纯文本
const noHeader = buildTableMd(3, 2, [['A', 'B'], ['1', '2']], false)
assert.ok(noHeader.includes('| --- | --- |'), '无标题表格必须含 GFM 分隔行（否则渲染成纯文本）')
assert.ok(noHeader.split('\n').length >= 3, '无标题表格必须有 3 行（数据 + 分隔 + 数据）')

// #141：带标题/无标题必须真正可区分，不能输出完全一样的 markdown
assert.notEqual(withHeader, noHeader, '带标题与无标题表格必须产生不同 markdown')
// 无标题版本首行应为空表头行（内容落到数据行，不再冒充「表头」）
const noHeaderFirst = noHeader.split('\n')[0]
assert.ok(/^\|\s*\|(?:\s*\|)*\s*\|$/.test(noHeaderFirst), '无标题表格首行必须是空表头行')

// #141：代码模式 fallback 的 buildTable（cm6-commands）也必须区分带/无标题
const cmds = readFileSync(new URL('../src/components/editor/facade/cm6/cm6-commands.ts', import.meta.url), 'utf8')
assert.match(cmds, /withHeaderRow !== false/, 'buildTable 必须读 withHeaderRow')
assert.match(cmds, /header \? headerCells\.join/, 'buildTable 带标题时必须用标题单元格')
assert.match(cmds, /Array\.from\(\{ length: cols \}, \(\) => ""\)/, 'buildTable 无标题时必须写空表头行')

// 越界收敛
assert.ok(buildTableMd(0, 0).split('\n').length >= 2, '0×0 也收敛为最小表格')
assert.ok(buildTableMd(100, 40).split('\n').length <= 51, '行数收敛到 50 以内')

console.log('buildTableMd ok')

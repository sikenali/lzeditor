import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const dlg = readFileSync(new URL('../src/components/panels/ExportDialog.tsx', import.meta.url), 'utf8')
const svc = readFileSync(new URL('../src/services/exportService.ts', import.meta.url), 'utf8')

assert.match(dlg, /id: 'pptx'/, '导出格式必须含 pptx')
assert.doesNotMatch(dlg, /id: 'xlsx'/, '导出格式必须移除 xlsx')
assert.match(svc, /exportPPTX/, '导出服务必须有 exportPPTX')
assert.match(svc, /pptxgenjs/, '必须用 pptxgenjs')
assert.match(svc, /splitHtmlByHeadings/, 'PPTX 必须按标题分页')
console.log('pptx-export ok')

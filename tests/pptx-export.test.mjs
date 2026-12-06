import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const dlg = readFileSync(new URL('../src/components/panels/ExportDialog.tsx', import.meta.url), 'utf8')
const svc = readFileSync(new URL('../src/services/exportService.ts', import.meta.url), 'utf8')

assert.match(dlg, /id: 'pptx'/, '导出格式必须含 pptx')
assert.doesNotMatch(dlg, /id: 'xlsx'/, '导出格式必须移除 xlsx')
assert.match(svc, /exportPPTX/, '导出服务必须有 exportPPTX')
assert.match(svc, /pptxgenjs/, '必须用 pptxgenjs')
// 与屏幕同源分页：复用 slidePagination，不再用正则切标题（splitHtmlByHeadings 已删）
assert.match(svc, /paginateSlides\(htmlToBlocks\(content\)\)/, 'PPTX 必须复用 slidePagination 分页')
assert.match(svc, /htmlToBlocks/, 'PPTX 必须有 htmlToBlocks 拆块')
// 微信兼容 section.ms-hd--hN 也要识别为标题（wechatSectionHeading 可能把 h2/h3 包成 section）
assert.match(svc, /ms-hd--h/, 'htmlToBlocks 必须识别微信兼容 section 标题')
// 结构保留：正文不再被压成一行无差别字符串（列表项目符号 + 块级换行）
assert.match(svc, /• /, 'htmlToPlainText 必须保留列表项目符号')
assert.match(svc, /isBlock/, 'htmlToPlainText 必须按块级元素换行')
// 图表一致性：PPTX 也要跑 renderDiagrams，mermaid SVG / echarts PNG 以图片插入
assert.match(svc, /const renderedContent = \['md', 'drawio'\]\.includes\(format\)/, 'ppt 必须跑 renderDiagrams（与屏幕 SlideMode 一致）')
assert.match(svc, /slideImageDataUrl/, 'PPTX 必须把已渲染图光栅化为图片插入')
assert.match(svc, /mermaid-diagram/, 'slideImageDataUrl 必须识别 mermaid SVG')
assert.match(svc, /img\[src\^="data:image\/png"\]/, 'slideImageDataUrl 必须识别 echarts PNG')
assert.match(svc, /createImageBitmap/, '必须用 createImageBitmap 光栅化 SVG')
assert.match(svc, /s\.addImage\(\{ data: part\.image/, 'PPTX 必须以 addImage 插入图表图片')
assert.match(svc, /s\.addText\(part\.text/, 'PPTX 非图块仍走 addText')
// xlsx 死代码已清
assert.doesNotMatch(svc, /exportXLSX|splitHtmlByHeadings|await import\('xlsx'\)/, 'xlsx 导出死代码应已移除')
console.log('pptx-export ok')

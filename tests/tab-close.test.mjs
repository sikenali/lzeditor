import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

// 结构性断言：editorStore 经 pendingSave → constants 链式 require() 原始内容文件，
// node 里加载不了，只能锁源码形状（与 doc-persistence.test.mjs 同理）。
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const store = read('src/store/editorStore.ts')
const bar = read('src/components/layout/DocumentMetaBar.tsx')
const catalog = read('src/utils/docCatalog.ts')

// 取 switchDoc / closeDoc / resetDocContent 三个动作的源码区间
const slice = (start, end) => {
  const i = store.indexOf(`${start}: (id: string)`)
  const j = store.indexOf(`${end}: (id: string)`)
  assert.ok(i !== -1 && j !== -1 && j > i, `找到 ${start} 与 ${end}`)
  return store.slice(i, j)
}
const closeDocBody = slice('closeDoc', 'resetDocContent')

test('CatalogEntry 带 open 标志（默认打开），saveCatalog 持久化 open', () => {
  assert.match(catalog, /open\?: boolean/, 'CatalogEntry 应声明 open 标志')
  assert.match(store, /open: d\.open/, 'saveCatalog 应把 open 持久化')
})

test('closeDoc 只收起标签（open:false），不删文档、不清正文', () => {
  assert.match(closeDocBody, /open: false/, 'closeDoc 应把文档标记为关闭而非移除')
  assert.doesNotMatch(closeDocBody, /docs\.filter\(\(d: any\) => d\.id !== id\)/, 'closeDoc 不应从 docs 移除文档')
  assert.doesNotMatch(closeDocBody, /removeItem\('lzeditor-doc-/, 'closeDoc 不得清掉正文存档（那是删除语义）')
  assert.match(closeDocBody, /saveCatalog\(\)/, 'closeDoc 仍要持久化（open:false 落盘）')
})

test('switchDoc 重开文档：置 open:true，且不持久化（与 last-doc 分工）', () => {
  const switchBody = slice('switchDoc', 'closeDoc')
  assert.match(switchBody, /open: true/, 'switchDoc 应把文档标记为打开')
  assert.doesNotMatch(switchBody, /saveCatalog\(\)/, 'switchDoc 不得调用 saveCatalog')
})

test('标签关闭：未保存弹保存提示，已保存直接收起', () => {
  assert.match(bar, /!doc\.system && doc\.open !== false/, 'userDocs 应过滤关闭的文档')
  assert.doesNotMatch(bar, /关闭并删除文档/, '关闭按钮文案不应再是「关闭并删除文档」')
  assert.match(bar, /isDocUnsaved\(/, '标签关闭必须判未保存')
  assert.match(bar, /saveCurrentDoc\(/, '保存并关闭必须调 saveCurrentDoc')
  assert.match(bar, /closeDoc\(doc\.id\)/, '已保存时/保存成功后调 closeDoc')
})

test('未保存关闭防护：弹窗文案 + 主窗口遍历未保存文档', () => {
  const modal = read('src/components/ui/ConfirmCloseModal.tsx')
  assert.match(modal, /关闭文档之前需要保存/, '弹窗必须提示关闭文档之前需要保存')
  assert.match(modal, /保存并关闭/, '弹窗必须有保存并关闭')
  assert.match(modal, /取消/, '弹窗必须有取消')
  const toolbar = read('src/components/layout/Toolbar.tsx')
  assert.match(toolbar, /unsavedOpenDocIds/, '主窗口关闭必须遍历未保存文档')
})

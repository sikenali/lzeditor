import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextUntitledIndex } from '../src/utils/untitledName.ts'

const doc = (title, open = true) => ({ title, open })

test('依次新建得到 1、2、3、4、5', () => {
  const docs = []
  for (let i = 1; i <= 5; i++) {
    const n = nextUntitledIndex(docs)
    assert.equal(n, i)
    docs.push(doc(`Untitled-${n}.md`))
  }
})

test('关闭 Untitled-1 后回收 1，2–5 仍占用 → 再新建是 6', () => {
  const docs = [
    doc('Untitled-1.md', false),
    doc('Untitled-2.md'),
    doc('Untitled-3.md'),
    doc('Untitled-4.md'),
    doc('Untitled-5.md'),
  ]
  assert.equal(nextUntitledIndex(docs), 1, '关闭的标签不占号，补回 1')
  docs.push(doc('Untitled-1.md'))
  assert.equal(nextUntitledIndex(docs), 6, '回收 1 后 2–5 仍占用，下一次是 6')
})

test('删除 Untitled-1 后新建仍然是 1', () => {
  const docs = [doc('Untitled-2.md'), doc('Untitled-3.md')]
  assert.equal(nextUntitledIndex(docs), 1)
})

test('重命名 Untitled-1 后编号回收，新建是 1', () => {
  const docs = [doc('我的文档.md'), doc('Untitled-2.md')]
  assert.equal(nextUntitledIndex(docs), 1)
})

test('其它标题/异常编号不参与占号', () => {
  assert.equal(nextUntitledIndex([doc('README.md'), doc('Untitled-abc.md')]), 1)
  assert.equal(nextUntitledIndex([doc('Untitled-0.md'), doc('Untitled-2.md')]), 1)
})

test('大小写与首尾空白不影响识别', () => {
  assert.equal(nextUntitledIndex([doc(' untitled-1.md ')]), 2)
})

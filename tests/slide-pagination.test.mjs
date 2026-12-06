import assert from 'node:assert/strict'
import { paginateSlides } from '../src/utils/slidePagination.ts'

const b = (headingLevel, html) => ({
  html,
  kind: headingLevel ? 'heading' : 'paragraph',
  headingLevel,
  line: 0,
})

// H1 后接段落 → 一张（H1 标题 + 直属段落）
const one = paginateSlides([b(1, '<h1>A</h1>'), b(0, '<p>x</p>')])
assert.equal(one.length, 1, '单个 H1 小节 = 一张')
assert.equal(one[0].headingLevel, 1)
assert.equal(one[0].blocks.length, 2)

// H1 后接 H2 → 两张，H2 直属内容归 H2 张
const two = paginateSlides([b(1, '<h1>A</h1>'), b(2, '<h2>B</h2>'), b(0, '<p>y</p>')])
assert.equal(two.length, 2, 'H1/H2 各一张')
assert.equal(two[1].headingLevel, 2)
assert.equal(two[1].blocks.length, 2)

// H3 不再起新张，并入当前 H2 张（H1/H2 才分页）
const three = paginateSlides([b(1, '<h1>A</h1>'), b(2, '<h2>B</h2>'), b(3, '<h3>C</h3>'), b(0, '<p>x</p>')])
assert.equal(three.length, 2, 'H1/H2 各一张，H3 并入 H2 张')
assert.equal(three[1].headingLevel, 2)
assert.equal(three[1].blocks.length, 3)

// H4 并入当前幻灯片，不另起
const h4 = paginateSlides([b(2, '<h2>B</h2>'), b(4, '<h4>D</h4>'), b(0, '<p>z</p>')])
assert.equal(h4.length, 1, 'H4 并入当前张')
assert.equal(h4[0].blocks.length, 3)

// 无标题 → 单张（headingLevel 0），内容不丢
const none = paginateSlides([b(0, '<p>a</p>'), b(0, '<p>b</p>')])
assert.equal(none.length, 1, '无标题文档 = 一张')
assert.equal(none[0].headingLevel, 0)
assert.equal(none[0].blocks.length, 2)

// 标题前的正文 → 单独一张 headingLevel 0（封面/引言），不丢块
const pre = paginateSlides([b(0, '<p>intro</p>'), b(1, '<h1>A</h1>'), b(0, '<p>x</p>')])
assert.equal(pre.length, 2, '标题前正文自成一张')
assert.equal(pre[0].headingLevel, 0)
assert.equal(pre[0].blocks.length, 1)
assert.equal(pre[1].headingLevel, 1)

// 空输入 → 空数组
assert.equal(paginateSlides([]).length, 0, '空输入返回空数组')

console.log('slidePagination ok')

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const tree = read('src/components/panels/LibraryTree.tsx')
const store = read('src/store/editorStore.ts')
const layout = read('src/styles/layout.css')

// 每个文档条目 hover 显示操作组；删除按钮在编辑按钮之前
assert.match(tree, /tree-actions/, '文档条目必须有操作组容器（hover 显示）')
assert.match(tree, /tree-delete-btn/, '文档条目必须有删除按钮')
const delIdx = tree.indexOf('tree-delete-btn')
// 文档条目的重命名按钮在文件夹重命名之后（最后一个），取 lastIndexOf
const editIdx = tree.lastIndexOf('tree-rename-btn')
assert.ok(delIdx !== -1 && editIdx !== -1 && delIdx < editIdx, '删除按钮必须在编辑按钮前')

// 内置文档（默认 README）也显示删除按钮；删除时由 store 写墓碑
assert.doesNotMatch(tree, /!\s*node\.builtin/, '内置文档也显示删除按钮')
assert.match(tree, /builtin:\s*doc\.builtin/, 'buildTree 必须传递 builtin')

// store 必须提供 deleteDoc，且删除当前文档后切相邻文档并落盘
assert.match(store, /deleteDoc:\s*\(id:\s*string\)/, 'editorStore 必须提供 deleteDoc(id)')
assert.match(store, /deleteDoc:[\s\S]*?saveCatalog\(\)/, 'deleteDoc 必须 saveCatalog')

// 样式：操作组默认透明、hover 显示
assert.match(layout, /\.tree-actions/, '必须有 .tree-actions 样式')

console.log('library delete checks passed')

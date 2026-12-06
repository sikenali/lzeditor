# 三项 UI 微调 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 完成三项 UI 微调——文档库删除图标（#72）、编辑区唯一滚动条（#45）、AI 面板 6 个动作 tag 单行（#32），保持可构建、测试不回归。

**Architecture:** 三处均为现有组件/样式的局部改动。`LibraryTree` 与 `editorStore` 是共享组件（侧栏+弹框自动一致）；滚动条走既有 `ScrollRail` + `.scroll-rail--preview` 样式；AI 面板复用 `ai-chat-quick-actions`、删除 4 模式行。

**Tech Stack:** React + TypeScript + Vite；测试用 `node --import tsx --test`（源码读取断言，同 `library-rename.test.mjs` 风格）。

**Spec:** `docs/superpowers/specs/2026-12-02-ui-refinements-design.md`

## Global Constraints

- 内置（builtin）文档（readme）不可删除；删除当前文档后自动切到相邻文档。
- 删除需二次确认，复用 `UiModal`/`UiButton` + `confirm-actions`（同 `ModelSettingsTab` 删除密钥）。
- 编辑器 rail 用现有 `.scroll-rail--preview` 窄轨样式（编辑器内已 `top:10px` 归位，勿改）。
- `ai-chat-quick-tag` 字号调小为 `12px`；`flex-wrap: nowrap` 单行不换行。

## Review Focus

- 删除当前打开的文档后，编辑器必须切到相邻文档而非空态/残留已删 id。
- 内置 readme 文档不得出现删除按钮（点了会删出厂文档，且恢复时重建）。
- 编辑器 rail 显示后，`.milkdown` 被加 `.rail-scroller` 隐藏原生滚动条，不出现双滚动条。
- 预览面板 rail 保持 `scroll-rail--hidden`，滚动仍与编辑器整体同步。
- AI 面板删除 4 模式行后，`AI_MODE_ORDER`/`AI_MODES` 无残留 UI 引用导致死代码。

---

### Task 1: #72 文档库删除图标

**Files:**
- Modify: `src/components/panels/LibraryTree.tsx`
- Modify: `src/store/editorStore.ts`
- Modify: `src/styles/layout.css`
- Test: `tests/library-delete.test.mjs` (new)

**Interfaces:**
- Consumes: `useEditorStore`（现有 `switchDoc`/`saveCatalog`/`docs`/`docsMd`/`activeDocId`）；`UiModal`/`UiButton`；`DocNode.builtin`。
- Produces: `deleteDoc(id: string): void`（editorStore）；`tree-delete-btn`、`tree-actions`（LibraryTree）。

- [x] **Step 1: 写失败测试 `tests/library-delete.test.mjs`**

```js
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
const editIdx = tree.indexOf('tree-rename-btn')
assert.ok(delIdx !== -1 && editIdx !== -1 && delIdx < editIdx, '删除按钮必须在编辑按钮前')

// 内置文档不显示删除按钮
assert.match(tree, /node\.builtin/, '内置文档必须隐藏删除按钮')
assert.match(tree, /builtin:\s*doc\.builtin/, 'buildTree 必须传递 builtin')

// store 必须提供 deleteDoc，且删除当前文档后切相邻文档并落盘
assert.match(store, /deleteDoc:\s*\(id:\s*string\)/, 'editorStore 必须提供 deleteDoc(id)')
assert.match(store, /deleteDoc:[\s\S]*?saveCatalog\(\)/, 'deleteDoc 必须 saveCatalog')

// 样式：操作组默认透明、hover 显示
assert.match(layout, /\.tree-actions/, '必须有 .tree-actions 样式')

console.log('library delete checks passed')
```

- [x] **Step 2: 运行验证失败**

Run: `node --import tsx --test tests/library-delete.test.mjs`
Expected: FAIL（缺 `tree-actions`/`tree-delete-btn`/`deleteDoc`）

- [x] **Step 3: 实现**

- `LibraryTree.tsx`：`DocNode` 增加 `builtin?: boolean`；`buildTree` 映射 `builtin: doc.builtin`；文档条目（`doc-item`）把编辑/删除按钮包进 `<span className="tree-actions">`，删除按钮（`tree-delete-btn`，`ri-delete-bin-line`）在编辑按钮前；`node.builtin` 时不渲染删除按钮；点击删除设 `confirmDeleteId` 并弹 `UiModal`（复用 `confirm-actions`）→ 确认后 `useEditorStore.getState().deleteDoc(node.id)`。
- `editorStore.ts`：新增 `deleteDoc(id)`——从 `docs`/`docsMd`/`localStorage('lzeditor-doc-'+id)` 移除；若 `activeDocId===id` 切相邻文档（复用 `closeDoc` 的选位逻辑，否则 `activeDocId=null`）；`saveCatalog()`。
- `layout.css`：`.tree-actions{opacity:0}`，`.library-tree-item:hover .tree-actions{opacity:1}`，`.tree-delete-btn` 与 `.tree-rename-btn` 同款按钮样式（可复用现有 `.tree-rename-btn` 视觉）。

- [x] **Step 4: 运行验证通过**

Run: `node --import tsx --test tests/library-delete.test.mjs`
Expected: PASS

- [x] **Step 5: 提交**

```bash
git add src/components/panels/LibraryTree.tsx src/store/editorStore.ts src/styles/layout.css
git commit -m "feat(library): 文档条目 hover 显示编辑+删除，删除 md（#72）"
```

---

### Task 2: #45 编辑区唯一滚动条

**Files:**
- Modify: `src/App.tsx:519-522`
- Test: `tests/editor-rail-wiring.test.mjs` (new)

**Interfaces:**
- Consumes: 现有 `ScrollRail`（编辑器右缘 `scroll-rail--preview`）；`SidebarPreview` rail 保持 `scroll-rail--hidden`。
- Produces: 编辑/代码模式下 `hideEditorRail` 恒 `false`，编辑器渲染唯一一条 rail。

- [x] **Step 1: 写失败测试 `tests/editor-rail-wiring.test.mjs`**

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const app = read('src/App.tsx')
const preview = read('src/components/sidebar/SidebarPreview.tsx')
const css = read('src/styles/scroll-rail.css')

// 编辑/代码模式编辑器右缘必须显示唯一一条 rail：hideEditorRail 恒 false
assert.match(app, /const hideEditorRail = false/, '编辑器 rail 不得再硬编码隐藏')
assert.match(app, /hideRail=\{hideEditorRail\}/, '编辑器/代码编辑器按 hideEditorRail 挂 rail')

// 预览面板 rail 保持视觉隐藏（不出现第二条）
assert.match(preview, /scroll-rail--hidden/, '预览 rail 必须保持 scroll-rail--hidden')

// 编辑器 rail 用 scroll-rail--preview 窄轨样式
assert.match(css, /\.lzeditor-editor-shell \.scroll-rail--preview/, '编辑器 rail 用 preview 窄轨样式')

console.log('editor rail wiring checks passed')
```

- [x] **Step 2: 运行验证失败**

Run: `node --import tsx --test tests/editor-rail-wiring.test.mjs`
Expected: FAIL（`const hideEditorRail = true` 仍在）

- [x] **Step 3: 实现**

`App.tsx:522`：`const hideEditorRail = true` → `false`，并更新上方注释（编辑/代码模式编辑器右缘显示唯一一条 `.scroll-rail--preview`；预览 rail 保持隐藏；滚动仍整体同步）。`SidebarPreview.tsx` 与 `scroll-rail.css` 不改。

- [x] **Step 4: 运行验证通过**

Run: `node --import tsx --test tests/editor-rail-wiring.test.mjs`
Expected: PASS

- [x] **Step 5: 提交**

```bash
git add src/App.tsx
git commit -m "fix(editor): 编辑/代码模式右缘显示唯一一条 scroll rail（#45）"
```

---

### Task 3: #32 AI 面板 6 个动作 tag 单行

**Files:**
- Modify: `src/components/editor/AIPanel.tsx:236-250`
- Modify: `src/styles/ai-chat.css:68-102, 104-144`
- Test: `tests/ai-chat-modes-rewire.test.mjs` (new)

**Interfaces:**
- Consumes: 现有 `QUICK_ACTIONS`（6 个）、`selectedAction`、`setSelectedAction`。
- Produces: `ai-chat-modes` 4 模式行删除；`ai-chat-quick-actions` 6 tag 单行不换行、字号 12px。

- [x] **Step 1: 写失败测试 `tests/ai-chat-modes-rewire.test.mjs`**

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const panel = read('src/components/editor/AIPanel.tsx')
const css = read('src/styles/ai-chat.css')

// 4 模式行（图标+文字）删除
assert.doesNotMatch(panel, /className="ai-chat-modes"/, '不得再渲染 4 模式 ai-chat-modes 行')

// 6 个动作 tag 保留
assert.match(panel, /ai-chat-quick-actions/, '快捷动作行保留')
assert.match(panel, /QUICK_ACTIONS\.map/, '6 个动作 tag 用 QUICK_ACTIONS 渲染')

// 单行不换行 + 字号调小
assert.match(css, /\.ai-chat-quick-actions\s*\{[\s\S]*?flex-wrap:\s*nowrap/, 'quick-actions 单行不换行')
assert.match(css, /\.ai-chat-quick-tag\s*\{[\s\S]*?font-size:\s*12px/, 'quick-tag 字号调小到 12px')

console.log('ai chat modes rewire checks passed')
```

- [x] **Step 2: 运行验证失败**

Run: `node --import tsx --test tests/ai-chat-modes-rewire.test.mjs`
Expected: FAIL（`ai-chat-modes` 仍在 / `flex-wrap:nowrap` 未设）

- [x] **Step 3: 实现**

- `AIPanel.tsx`：删除 `ai-chat-modes` 行（`AI_MODE_ORDER.map` 的 4 模式按钮）；保留 `ai-chat-quick-actions` 行（6 个 `QUICK_ACTIONS` tag）。
- `ai-chat.css`：`.ai-chat-quick-actions` 改 `flex-wrap: nowrap; overflow-x: auto;`（单行不换行）；`.ai-chat-quick-tag` 字号 `13px`→`12px`；删除 `.ai-chat-modes`/`.ai-chat-mode` 相关样式（68-102）。

- [x] **Step 4: 运行验证通过**

Run: `node --import tsx --test tests/ai-chat-modes-rewire.test.mjs`
Expected: PASS

- [x] **Step 5: 提交**

```bash
git add src/components/editor/AIPanel.tsx src/styles/ai-chat.css
git commit -m "refactor(ai): 动作 tag 只保留 6 个单行显示，移除 4 模式行（#32）"
```

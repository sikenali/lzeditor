# 侧栏贴合标签栏 + README 优化实施计划（#82/#83）

> **For agentic workers:** REQUIRED SUB-SKILL: 使用 superpowers:executing-plans 逐任务实施。步骤用 checkbox（`- [ ]`）追踪。

**Goal:** 左导航模式下让文档标签栏横跨全宽、所有侧栏统一从标签栏下沿贴合填满（#82）；补强 README 功能说明（公众号功能、更强描述、副标题上方 logo）（#83）。

**Architecture:** #82 为 JSX 结构微调（把 DocumentMetaBar 从 .app-center 移到 .app-left-layout 顶层）+ 删除一条 CSS 隐藏规则；#83 为纯 README 内容改写。均无运行时逻辑改动。

**Tech Stack:** React + TypeScript + 原生 CSS + Markdown。

**Spec:** `docs/superpowers/specs/2026-12-02-sidebar-meta-bar-and-readme-design.md`

## Global Constraints

- `tests/` 在 `.gitignore` 中：测试改动本地验证，不被 git 跟踪。
- 并行进程在活跃提交同一仓库（layout.css 等）：提交前先 `git status`，必要时 `git add -p` 只暂存自己的 hunk。
- 标签栏渲染条件不变：仅 `appMode !== style/history/read` 且 enableTabs 且有文档时渲染。
- README logo 用仓库内 `public/logo.svg`（相对路径，GitHub 可渲染）。

## Review Focus

- 左模式标签栏横跨全宽后，rail/文档库/大纲/编辑区/右栏是否都从标签栏下沿开始、贴合填满，无重叠或悬空。
- 标签栏隐藏的模式（style/history/read）下 rail 回到顶部是否可用、不报错。
- 顶栏模式（navMode='top'）不得被本改动影响（其标签栏本已贴合）。
- README 改动不得破坏内置文档「README.md」相关断言（那些查的是应用内置文档标题，非仓库 README 内容）。
- logo 引用路径必须能在 GitHub README 渲染（相对路径 `public/logo.svg`）。

---

### Task 1: #82 左模式标签栏横跨全宽、侧栏贴合其下（App.tsx + layout.css）

**Files:**
- Modify: `src/App.tsx`（leftLayout 内 DocumentMetaBar 位置，约 608 行）
- Modify: `src/styles/layout.css`（删除 `.app.nav-mode-left .document-meta-bar { display:none }`，约 1019 行）
- Test: `tests/left-mode-meta-bar.test.mjs`（新建）

**Interfaces:**
- Consumes: `DocumentMetaBar` 组件（渲染条件不变）。
- Produces: 左布局顶层出现 `<DocumentMetaBar />`（`.app-left-layout` 直接子级、`.app-left-body` 之前）；layout.css 无左模式隐藏标签栏规则。

- [ ] **Step 1: 写失败测试（新建 `tests/left-mode-meta-bar.test.mjs`）**

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const app = read('src/App.tsx')
const layoutCss = read('src/styles/layout.css')

// 左模式不再隐藏标签栏
assert.doesNotMatch(layoutCss, /\.app\.nav-mode-left \.document-meta-bar\s*\{[^}]*display:\s*none/, '左模式标签栏不应再被 display:none 隐藏（#82）')

// 左布局：DocumentMetaBar 应在 .app-left-body 之前（横跨全宽贴合其下），且不在 .app-center 内
const leftStart = app.indexOf('const leftLayout')
const metaInLeft = app.indexOf('<DocumentMetaBar />', leftStart)
const bodyInLeft = app.indexOf('<div className="app-left-body">', leftStart)
const centerInLeft = app.indexOf('<div className="app-center">', leftStart)
assert.ok(metaInLeft > -1, '左布局必须渲染 DocumentMetaBar（#82）')
assert.ok(metaInLeft < bodyInLeft, '左布局 DocumentMetaBar 应在 .app-left-body 之前横跨全宽（#82）')
assert.ok(metaInLeft < centerInLeft, '左布局 DocumentMetaBar 不再位于 .app-center 内（#82）')
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --import tsx --test tests/left-mode-meta-bar.test.mjs`
Expected: FAIL（`display:none` 规则仍在 / metaInLeft 不在 body 前）

- [ ] **Step 3: 改 `src/App.tsx` leftLayout**

把 `<DocumentMetaBar />` 从 `.app-center` 内移除，改为 `.app-left-layout` 的直接子级、置于 `.app-left-body` 之上（保留原渲染条件 `(appMode !== 'style' && appMode !== 'history' && appMode !== 'read')`）。`.app-center` 内只留 `<div className="app-editor-area">`。

- [ ] **Step 4: 改 `src/styles/layout.css` 删除隐藏规则**

删除 `.app.nav-mode-left .document-meta-bar  { display: none; }` 整条。保留 `.app.nav-mode-left .app-main` 等其他规则。

- [ ] **Step 5: 运行测试确认通过 + tsc**

Run: `node --import tsx --test tests/left-mode-meta-bar.test.mjs && npx tsc --noEmit`
Expected: PASS + tsc 无错误

- [ ] **Step 6: 提交**

```bash
git add src/App.tsx src/styles/layout.css
git commit -m "fix(layout): #82 左模式标签栏横跨全宽、侧栏统一贴合其下"
```

### Task 2: #83 README 功能说明优化（README.md）

**Files:**
- Modify: `README.md`
- Test: `tests/readme-content.test.mjs`（新建）

**Interfaces:**
- Consumes: 现有 README 结构（软件说明/核心功能表/部署/声明/License）。
- Produces: README 含公众号功能条目、副标题上方 logo 引用、更有气势的软件说明首段。

- [ ] **Step 1: 写失败测试（新建 `tests/readme-content.test.mjs`）**

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')

// 核心功能含公众号功能说明
assert.match(readme, /公众号/, 'README 核心功能需含公众号功能说明（#83）')
// 副标题上方有 logo 引用
assert.match(readme, /logo\.svg/, 'README 需引用 public/logo.svg（#83）')
const logoIdx = readme.indexOf('logo.svg')
const subtitleIdx = readme.indexOf('轻文档 · Markdown · AI 辅助写作 · 多端可用')
assert.ok(logoIdx > -1 && logoIdx < subtitleIdx, 'logo 应在「轻文档 · …」副标题上方（#83）')
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --import tsx --test tests/readme-content.test.mjs`
Expected: FAIL（README 当前无「公众号」、无 logo.svg）

- [ ] **Step 3: 改写 `README.md`**

- 在「轻文档 · Markdown · AI 辅助写作 · 多端可用」上方加居中 logo：`<p align="center"><img src="public/logo.svg" width="112" height="112" alt="LZEditor logo"></p>`。
- 核心功能表新增「公众号排版」条目（公众号文章样式预览/导出、微信排版适配、一键导出公众号可粘贴内容）。
- 按项目特点补强现有条目描述并新增合理功能点（多端/LPK/桌面、隐私等）。
- 重写「软件说明」首段：更有气势、突出定位与差异化（离线本地存储、AI 辅助、公众号排版、多端部署），保持事实准确（不夸大为不存在的能力）。

- [ ] **Step 4: 运行测试确认通过**

Run: `node --import tsx --test tests/readme-content.test.mjs`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add README.md
git commit -m "docs(readme): #83 补强功能说明（公众号/logo/更强描述）"
```

---

## 最终验证

- [ ] **全部任务完成后**：`npx tsc --noEmit`（无错误）、`npm run test`（除并行进程相关既有失败外通过）、`npm run build`（成功）。

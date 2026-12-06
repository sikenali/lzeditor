# 幻灯片模式（#146）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把阅读模式替换成幻灯片模式——按 H1/H2/H3 标题分页的单屏演示，带 logo/水印/下一张 mini 预览，并可导出 PPTX。

**Architecture:** 新建纯函数 `slidePagination.ts` 做标题分页；新建 `SlideMode.tsx` + `slide-mode.css` 替换 `ReadMode.tsx`；`appMode` 联合类型 `'read'`→`'slide'`；导出侧用 `pptxgenjs` 新增 PPTX、移除 xlsx；最后清理阅读模式残留与测试守卫。

**Tech Stack:** React 19、Zustand、Milkdown/ACKS 渲染（`renderAcksArticleWithVars`）、`pptxgenjs`、node:test（`tests/*.test.mjs` 静态/纯函数守卫）。

**Spec:** `docs/superpowers/specs/2026-12-04-slide-mode-design.md`

## Global Constraints

- 内容渲染必须与即时预览/编辑区同源：`renderAcksArticleWithVars`（不新写渲染器）。
- 幻灯片背景随内容主题：容器用 `background: var(--doc-bg, ...)`，`.app` 根已带 `data-content-theme`。
- 键盘切换忽略可编辑目标（INPUT/TEXTAREA/SELECT/contentEditable）。
- 无文档（`activeDocId` 为空）不进入幻灯片模式。
- 每张幻灯片 = 一个 H1/H2/H3 标题 + 其直属内容块；内容不重复、不丢块。
- 左导航（`.app.nav-mode-left`）下底部工具栏保持竖排逻辑不变。
- 测试文件在 `tests/`（gitignored），只做本地验证，不提交。

## Review Focus

- **无标题文档**：整篇都是段落时，幻灯片模式必须仍能显示内容（退化为一张），不能空白。
- **标题内容超出幻灯片高度**：必须缩放适配或可滚，不能无声裁切/溢出。
- **H4+ 标题**：应并入最近的 H1/H2/H3 幻灯片作为内容，不丢块、不另起幻灯片。
- **空白/空文档**：应显示空态，不崩溃。
- **键盘导航不劫持输入框**：焦点在输入框时 ↑↓ 不翻页。

---

### Task 1: 标题分页纯函数 `slidePagination.ts`

**Files:**
- Create: `src/utils/slidePagination.ts`
- Test: `tests/slide-pagination.test.mjs`

**Interfaces:**
- Consumes: `BlockKind`/`isHeading` from `src/utils/blockKind.ts`。
- Produces:
  - `interface SlideBlock { html: string; kind: BlockKind; headingLevel: number; line: number }`
  - `interface Slide { headingLevel: number; headingHtml: string; blocks: SlideBlock[]; line: number }`
  - `export function paginateSlides(blocks: SlideBlock[]): Slide[]` —— 按标题层级分页；H1/H2/H3 起新幻灯片；H4+ 与普通块并入当前幻灯片；无标题时返回单个（headingLevel 0）幻灯片。

- [ ] **Step 1: Write the failing test**

```js
import assert from 'node:assert/strict'
import { paginateSlides } from '../src/utils/slidePagination.ts'

const b = (headingLevel, html) => ({ html, kind: headingLevel ? 'heading' : 'paragraph', headingLevel, line: 0 })

// H1 后接段落 → 一张
const one = paginateSlides([b(1, '<h1>A</h1>'), b(0, '<p>x</p>')])
assert.equal(one.length, 1)
assert.equal(one[0].blocks.length, 1)

// H1 后接 H2 → 两张，H2 直属内容归 H2 张
const two = paginateSlides([b(1, '<h1>A</h1>'), b(2, '<h2>B</h2>'), b(0, '<p>y</p>')])
assert.equal(two.length, 2)
assert.equal(two[1].headingLevel, 2)
assert.equal(two[1].blocks.length, 1)

// H4 并入当前幻灯片，不另起
const h4 = paginateSlides([b(2, '<h2>B</h2>'), b(4, '<h4>D</h4>'), b(0, '<p>z</p>')])
assert.equal(h4.length, 1)
assert.equal(h4[0].blocks.length, 2)

// 无标题 → 单张（headingLevel 0），内容不丢
const none = paginateSlides([b(0, '<p>a</p>'), b(0, '<p>b</p>')])
assert.equal(none.length, 1)
assert.equal(none[0].headingLevel, 0)
assert.equal(none[0].blocks.length, 2)

// 空输入 → 空数组
assert.equal(paginateSlides([]).length, 0)

console.log('slidePagination ok')
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/slide-pagination.test.mjs`
Expected: FAIL（模块/函数不存在）。

- [ ] **Step 3: Implement `paginateSlides` in `src/utils/slidePagination.ts`**

按序扫描：`headingLevel` 1-3 且大于等于「当前幻灯片起始标题级别」时起新幻灯片；H4+（或 headingLevel 4+）与普通块并入当前幻灯片；没有当前幻灯片时先建一张 `headingLevel 0` 承接；空输入返回 `[]`。标题块自身也进该幻灯片 `blocks`。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --import tsx --test tests/slide-pagination.test.mjs`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add src/utils/slidePagination.ts
git commit -m "feat(slide): 标题层级分页纯函数 slidePagination"
```

---

### Task 2: SlideMode 组件 + CSS + 重命名接线（模式端到端）

**Files:**
- Create: `src/components/editor/SlideMode.tsx`
- Create: `src/styles/slide-mode.css`
- Modify: `src/shared/types.ts`（`appMode` 联合类型加 `'slide'`、去 `'read'`；`readLayout/readFontSize` 保留为幻灯片用）
- Modify: `src/store/editorStore.ts`（`setAppMode` 类型 `'slide'`）
- Modify: `src/components/layout/editorActions.tsx:81`（label `幻灯片模式`、icon 演示类、action `slide`；`modeAction` 的 `'style'||'read'` → `'style'||'slide'`）
- Modify: `src/App.tsx`（`appMode==='read'` 分支 → `'slide'` 渲染 `<SlideMode/>`；快捷键 `Shift+R` 的 read→slide；排除 `read` 的布局判断改 `slide`）
- Modify: `src/utils/modeLayout.ts`（`shouldShowCenterColumn`/`shouldShowRightPanel` 的 `'read'`→`'slide'`）
- Modify: `src/components/sidebar/SidebarOutline.tsx`（`appMode==='read'` → `'slide'`）
- Modify: `src/components/panels/settings/ShortcutSettingsTab.tsx`（文案 `阅读模式`→`幻灯片模式`）
- Test: `tests/slide-mode.test.mjs`

**Interfaces:**
- Consumes: `paginateSlides`（Task 1）；`renderAcksArticleWithVars`、`mdToHtml`、`parseMdOutline`、`getDocMd`、`resolveTheme`、`registerOutlineJumper/clearOutlineJumper`、`useEditorStore`（`readFontSize/readLayout`）。
- Produces: `export const SlideMode: React.FC` —— 根 `.slide-mode`；内容区 `.slide-canvas`；左上 `.slide-logo`（`/logo.svg`）；右上 `.slide-watermark`（`Via by 懒猫编辑器`）；底部 `.read-mode-toolbar`（沿用按钮）。

- [ ] **Step 1: Write the failing test**（源码/接线守卫）

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

assert.match(read('src/components/editor/SlideMode.tsx'), /export const SlideMode/, 'SlideMode 组件必须存在')
assert.match(read('src/styles/slide-mode.css'), /\.slide-canvas/, '幻灯片 CSS 必须存在')
const actions = read('src/components/layout/editorActions.tsx')
assert.match(actions, /label: '幻灯片模式'/, '菜单项必须改名幻灯片模式')
assert.doesNotMatch(actions, /label: '阅读模式'/, '旧阅读模式菜单项必须移除')
const app = read('src/App.tsx')
assert.match(app, /appMode === 'slide'/, 'App 必须渲染 slide 模式')
assert.doesNotMatch(app, /appMode === 'read'/, 'App 不得再引用 read')
const types = read('src/shared/types.ts')
assert.match(types, /'slide'/, 'appMode 联合类型必须含 slide')
console.log('slide-mode ok')
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/slide-mode.test.mjs`
Expected: FAIL（SlideMode/slide-mode.css 不存在、菜单仍是阅读模式）。

- [ ] **Step 3: Implement**（组件骨架 + 接线 + 样式骨架）

- `SlideMode.tsx`：用 `mdToHtml(md,{lines:true})`→`renderAcksArticleWithVars` 得 html，拆出块（复用 ReadMode 的探针/`tagToKind`/`data-line` 思路）→ `paginateSlides` → 渲染当前张（logo/水印/`--doc-bg` 背景/大字号/`data-content-theme` 内容）。键盘 ↑/↓、Home/End、上一页/下一页按钮、编辑模式按钮。溢出用 `transform: scale()` 适配（超出高度时按可用高/内容高缩放）。
- `slide-mode.css`：`.slide-mode`/`.slide-canvas`/`.slide-logo`/`.slide-watermark`/`.slide-content`/`.slide-stage`；水印斜置半透明；字体基准 22-26px。
- 全仓 `'read'`→`'slide'`（App/types/store/modeLayout/SidebarOutline/ShortcutSettingsTab/editorActions）。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --import tsx --test tests/slide-mode.test.mjs`
Expected: PASS。再跑 `npm run typecheck`（期望通过）。

- [ ] **Step 5: Commit**

```bash
git add src/components/editor/SlideMode.tsx src/styles/slide-mode.css src/shared/types.ts src/store/editorStore.ts src/components/layout/editorActions.tsx src/App.tsx src/utils/modeLayout.ts src/components/sidebar/SidebarOutline.tsx src/components/panels/settings/ShortcutSettingsTab.tsx
git commit -m "feat(slide): 幻灯片模式组件/样式/接线，appMode read→slide"
```

---

### Task 3: 右下角下一张 mini 预览 + 显隐切换按钮

**Files:**
- Modify: `src/components/editor/SlideMode.tsx`（新增小窗预览 + 切换按钮）
- Modify: `src/styles/slide-mode.css`
- Test: `tests/slide-preview.test.mjs`

**Interfaces:**
- Consumes: Task 2 的 `SlideMode`、`paginateSlides` 结果（取下一张）。
- Produces: `.slide-preview-mini`（缩放渲染下一张，`data-visible` 默认隐藏）；工具栏新增按钮 `.slide-preview-toggle` 位于 `.read-mode-exit-btn` 左侧。

- [ ] **Step 1: Write the failing test**

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const src = readFileSync(new URL('../src/components/editor/SlideMode.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/styles/slide-mode.css', import.meta.url), 'utf8')
assert.match(src, /slide-preview-mini/, '必须有小窗预览元素')
assert.match(src, /slide-preview-toggle/, '必须有显隐切换按钮')
assert.match(css, /\.slide-preview-mini/, '小窗预览样式必须存在')
// 默认隐藏：初始状态 false 或 CSS 默认 display none
assert.match(src, /previewVisible.*false|useState\(false\)/, '小窗默认隐藏')
console.log('slide-preview ok')
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/slide-preview.test.mjs`
Expected: FAIL。

- [ ] **Step 3: Implement**

- 预览：取 `slides[current+1]`，用一个缩小容器渲染其内容（`transform: scale(0.2)` 之类的 mini 版），点击 `go(1)`。
- 切换按钮：放在 `.read-mode-exit-btn` 左边，`useState(false)` 默认隐藏；点击切换 `.slide-preview-mini` 的显隐。左导航竖排时也在编辑模式按钮上方。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --import tsx --test tests/slide-preview.test.mjs`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add src/components/editor/SlideMode.tsx src/styles/slide-mode.css
git commit -m "feat(slide): 下一张 mini 预览 + 显隐切换按钮（默认隐藏）"
```

---

### Task 4: PPTX 导出（移除 xlsx，新增 pptxgenjs）

**Files:**
- Modify: `src/components/panels/ExportDialog.tsx:33-42`（移除 xlsx，新增 pptx）
- Modify: `src/services/exportService.ts`（`ExportOptions.format` 加 `'pptx'`、`exportDocument` 分支 `exportPPTX`、移除/弃用 `exportXLSX`）
- Modify: `package.json`（新增 `pptxgenjs` 依赖）
- Test: `tests/pptx-export.test.mjs`

**Interfaces:**
- Consumes: `paginateSlides` 结果（每张 → 一页 PPT）；`ExportOptions`。
- Produces: `async function exportPPTX(title: string, slides: Slide[]): Promise<void>`；`EXPORT_FORMATS` 含 `{ id:'pptx', name:'PPTX', icon:'ri-file-ppt-2-fill', desc:'演示', ... }`。

- [ ] **Step 1: Write the failing test**

```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const dlg = readFileSync(new URL('../src/components/panels/ExportDialog.tsx', import.meta.url), 'utf8')
const svc = readFileSync(new URL('../src/services/exportService.ts', import.meta.url), 'utf8')
assert.match(dlg, /id: 'pptx'/, '导出格式必须含 pptx')
assert.doesNotMatch(dlg, /id: 'xlsx'/, '导出格式必须移除 xlsx')
assert.match(svc, /exportPPTX/, '导出服务必须有 exportPPTX')
assert.match(svc, /pptxgenjs/, '必须用 pptxgenjs')
console.log('pptx-export ok')
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/pptx-export.test.mjs`
Expected: FAIL。

- [ ] **Step 3: Implement**

- `ExportDialog.tsx`：格式列表 xlsx→pptx（图标 `ri-file-ppt-2-fill`）。
- `exportService.ts`：`exportPPTX` 动态 `import('pptxgenjs')`；按幻灯片逐页 `addSlide`、标题+内容文本框/图片；保存 `.pptx`。移除 `exportXLSX` 或保留但不再被格式引用。
- `package.json`：`pptxgenjs` 依赖（`npm i pptxgenjs`）。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --import tsx --test tests/pptx-export.test.mjs`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add src/components/panels/ExportDialog.tsx src/services/exportService.ts package.json package-lock.json
git commit -m "feat(export): 导出 PPTX（pptxgenjs），移除 xlsx"
```

---

### Task 5: 清理阅读模式残留 + 更新测试守卫

**Files:**
- Delete: `src/components/editor/ReadMode.tsx`（若已被 SlideMode 取代且无引用）
- Modify: `src/styles/read-mode.css`（移除双联页/书脊/翻页相关 `.read-spread`/`.read-page--left/--right`/`.read-spine`/`read-turn-*`；保留底部工具栏样式或迁入 slide-mode.css）
- Modify: `tests/ui-persist-fixes.test.mjs`、`tests/history-panel-single-render.test.mjs`（read→slide 引用）
- Test: `tests/slide-cleanup.test.mjs`

**Interfaces:**
- Consumes: 前序任务。
- Produces: 仓库内不再有 `appMode==='read'` / `阅读模式` 残留（除必要历史注释）。

- [ ] **Step 1: Write the failing test**

```js
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
assert.ok(!existsSync(new URL('../src/components/editor/ReadMode.tsx', import.meta.url)), 'ReadMode.tsx 应删除')
const css = read('src/styles/read-mode.css')
assert.doesNotMatch(css, /\.read-spine/, '书脊样式应移除')
assert.doesNotMatch(css, /read-turn-out/, '翻页关键帧应移除')
const app = read('src/App.tsx')
assert.doesNotMatch(app, /ReadMode/, 'App 不得再引用 ReadMode')
console.log('slide-cleanup ok')
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/slide-cleanup.test.mjs`
Expected: FAIL（ReadMode 仍存在/样式仍在）。

- [ ] **Step 3: Implement**

- 删除 `ReadMode.tsx`；把仍需的底部工具栏样式迁到 `slide-mode.css`，从 `read-mode.css` 删除书本/书脊/翻页样式。
- 更新两个守卫测试的 read→slide 断言。
- 全仓 grep `read`（appMode/文案）确认无残留。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --import tsx --test tests/slide-cleanup.test.mjs`
Expected: PASS。再跑 `npm run test`（期望全绿）。

- [ ] **Step 5: Commit**

```bash
git add src/components/editor/ReadMode.tsx src/styles/read-mode.css tests/ui-persist-fixes.test.mjs tests/history-panel-single-render.test.mjs
git commit -m "refactor(slide): 清理阅读模式残留，更新守卫测试"
```

---

## Self-Review

- **Spec coverage:** 菜单改名(T2) / 标题分页(T1) / 单屏去双联页(T2,T5) / logo+水印(T2) / 内容主题背景+大字号(T2) / 底部工具栏+新增切换按钮(T3) / mini 预览(T3) / ↑↓+按钮导航(T2) / PPTX 导出(T4) / 清理(T5) —— 全覆盖。
- **Step scan:** 每步单一可核验结果；测试为先、实现后验证。
- **Type consistency:** `Slide`/`SlideBlock` 在 T1 定义，T2/T3/T4 复用；`exportPPTX(title, slides)` 在 T4 定义并被 `exportDocument` 分支引用。
- **Review Focus:** 无标题文档(T1 单张 + T2 渲染)、溢出缩放(T2)、H4+(T1 并入)、空文档(T1 空数组 + T2 空态)、键盘不劫持(T2)。
- **Proportion:** 计划聚焦接口/测试/接线，未代写实现细节。

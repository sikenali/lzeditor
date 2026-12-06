# 幻灯片分页 H1/H2 + 内容按编辑模式排版 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 幻灯片按 H1/H2 分页（H3 并入内容），每页正文用编辑器同款排版，保留内容主题底色。

**Architecture:** 分页边界从 H1/H2/H3 收到 H1/H2；幻灯片内容不再走 ACKS 主题（`renderAcksArticleWithVars`），改用 `mdToHtml` 原生 HTML（真实 `h1/p/blockquote/pre/table` + `data-line`），并给 `.slide-content`/`.slide-preview-mini-content` 写编辑器同款排版（颜色用内容主题 `--doc-*`，自 `.app[data-content-theme]` 级联）。

**Tech Stack:** React + TS、CSS（globals.css / slide-mode.css）、node:test。

**Spec:** `docs/superpowers/specs/2026-12-05-slide-h1h2-editor-style-design.md`

## Global Constraints

- 分页纯函数 `paginateSlides` 不碰 DOM/React（可单测）。
- 幻灯片内容必须保留 `data-line`（分页/大纲跳转依赖）。
- 内容主题色一律用 `--doc-*`（`--doc-bg/--doc-text/--doc-accent/--doc-code-bg/--doc-border`），不用 app 排版 token。
- 编辑器样式来源：`globals.css` `.lz-editor-content`（h1 28px、h2 20px `##`+短杠、h3 16px `###`、p 15px/1.75、blockquote 左强调色、pre/code/table）。
- `tsc --noEmit` 无未使用导入（`noUnusedLocals`）。

## Review Focus

1. H3 不再起张：H1→H2→H3 文档应产出 2 张，H3 内容归 H2 张 —— 由 Task 1 测试钉住。
2. 幻灯片正文用编辑器字号/装饰，不被 `.preview-doc` 居中 H1 / 下划线 H2 污染 —— 由 Task 2 视觉/构建验证。
3. 内容主题深色下正文可读（`--doc-*` 跟随深色）—— Task 2 检查 `.slide-content` 用 `--doc-text` 而非 app `--text-primary`。
4. 小窗预览（下一张缩略）与主画布同源同风格 —— Task 2 对 `.slide-preview-mini-content` 同规则。

---

### Task 1: 分页按 H1/H2 起张（H3 并入）

**Files:**
- Modify: `src/utils/slidePagination.ts:42`（`isSlideHeading` 边界）
- Test: `tests/slide-pagination.test.mjs:23-25`（H3 断言）

**Interfaces:**
- Consumes: 无
- Produces: `paginateSlides(blocks): Slide[]`，边界为 `headingLevel >= 1 && <= 2`

- [ ] **Step 1: 更新测试——H3 不再起张，并入当前（H2）张**

将 `tests/slide-pagination.test.mjs` 的 H3 用例改为期望 2 张：
```js
const three = paginateSlides([b(1, '<h1>A</h1>'), b(2, '<h2>B</h2>'), b(3, '<h3>C</h3>'), b(0, '<p>x</p>')])
assert.equal(three.length, 2, 'H1/H2 各一张，H3 并入 H2 张')
assert.equal(three[1].headingLevel, 2)
assert.equal(three[1].blocks.length, 3)
```

- [ ] **Step 2: 运行测试确认失败（当前仍按 H3 起张）**

Run: `node --import tsx --test tests/slide-pagination.test.mjs`
Expected: FAIL（`three.length` 为 3 而非 2）

- [ ] **Step 3: 改分页边界 `src/utils/slidePagination.ts:42`**

`block.headingLevel >= 1 && block.headingLevel <= 3` → `block.headingLevel >= 1 && block.headingLevel <= 2`；同步第 6-9、27 行注释（H1/H2 起张、H3 并入内容）。

- [ ] **Step 4: 运行测试确认通过**

Run: `node --import tsx --test tests/slide-pagination.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/utils/slidePagination.ts tests/slide-pagination.test.mjs
git commit -m "feat(slide): 分页按 H1/H2 起张，H3 并入内容 #152"
```

---

### Task 2: 幻灯片正文改编辑器排版（去 ACKS 主题）

**Files:**
- Modify: `src/components/editor/SlideMode.tsx`
- Modify: `src/styles/slide-mode.css`

**Interfaces:**
- Consumes: Task 1 的 `paginateSlides` 边界（H1/H2）。
- Produces: `.slide-content`（及 `.slide-preview-mini-content`）编辑器同款排版；内容为 `mdToHtml` 原生 HTML。

- [ ] **Step 1: 改 `SlideMode.tsx` 渲染为原生 HTML**

去掉 `renderAcksArticleWithVars` 及其产物：
```ts
// 旧：const themed = useMemo(() => renderAcksArticleWithVars(mdToHtml(...), theme, overrides), [...])
const html = useMemo(() => {
  if (!md.trim()) return ''
  return mdToHtml(md, undefined, { lines: true }) || ''
}, [md])
```
删除 `effectiveOverrides` useMemo、`typographyTheme`/`themeOverrides`/`fineTuning` 状态及 `renderAcksArticleWithVars`/`DEFAULT_TYPOGRAPHY_THEME` 导入（避免 `noUnusedLocals`）。内容容器 class `slide-content read-article-body preview-doc` → `slide-content`；小窗容器 `slide-preview-mini-content read-article-body preview-doc` → `slide-preview-mini-content`。删除容器上 `style={{ ...(themed.vars) }}`。

- [ ] **Step 2: 加 `.slide-content`/`.slide-preview-mini-content` 编辑器排版（`slide-mode.css`）**

镜像 `globals.css` `.lz-editor-content`：h1/h2/h3（`##`/`###` 前缀、h2 强调色短杠）、p、strong、a、blockquote、ul/ol、li/marker、code、pre、hr、table/th/td；颜色/底色用 `--doc-*`（如 `color: var(--doc-text)`、`a { color: var(--doc-accent) }`、`pre { background: var(--doc-code-bg) }`），字体 `var(--font-sans)`。小窗保留其 11px 小字号覆盖。删除已失效的 `.slide-content ... .md-doc/.ms-doc` 覆盖（不再有 ACKS 文章）。

- [ ] **Step 3: 构建验证**

Run: `npm run build` 与 `node --import tsx --test tests/slide-pagination.test.mjs tests/slide-mode.test.mjs`
Expected: build 通过、测试 PASS；`grep -n "renderAcksArticleWithVars\|md-doc" src/components/editor/SlideMode.tsx src/styles/slide-mode.css` 无残留。

- [ ] **Step 4: 视觉验证（无头浏览器，见 `tests/e2e/` 既有 probe 模式）**

进入幻灯片模式，确认：正文为编辑器同款排版（h2 带 `##`+短杠、h3 `###`、p 15px/1.75）；内容主题底保留；深色下正文可读；H3 不再分页；小窗预览同风格。

- [ ] **Step 5: Commit**

```bash
git add src/components/editor/SlideMode.tsx src/styles/slide-mode.css
git commit -m "feat(slide): 幻灯片正文改编辑器同款排版，保留内容主题底 #152"
```

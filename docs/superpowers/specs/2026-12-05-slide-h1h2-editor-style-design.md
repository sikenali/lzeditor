# 幻灯片分页 H1/H2 + 内容按编辑模式排版（设计）

- 日期：2026-12-05
- 范围：幻灯片模式（#146 / #152）
- 意图：幻灯片按 **H1/H2** 分页（不再按 H3），且每页正文的排版与**编辑模式（WYSIWYG）一致**，同时保留幻灯片内容主题底色。

## 背景（现状）

- 分页：`src/utils/slidePagination.ts` 的 `paginateSlides` 把 **H1/H2/H3** 都当作分页边界（`headingLevel >= 1 && <= 3`）。H4+ 与正文块并入当前张。
- 内容渲染：`SlideMode.tsx` 用 `renderAcksArticleWithVars(...)` 把 `mdToHtml` 结果包成 ACKS 文章（`<section class="md-doc">`/`ms-doc`），应用 ACKS 排版主题（衬线/字距/自定义标题装饰/`md-p`/`md-bq` 类），观感与编辑器不同。
- 编辑器（`.lz-editor-content`，globals.css）：无衬线、h1 28px、h2 20px（`##` 前缀 + 强调色短杠）、h3 16px（`###` 前缀）、p 15px/1.75、左侧强调色引用块、code/pre/表格等。

## 目标 / 非目标

- 目标：H1/H2 起张、H3 作为内容并入；幻灯片正文排版 = 编辑器排版；保留内容主题底（`--doc-bg`）。
- 非目标：不改编辑器本身；不引入新的排版主题；内容主题（配色/底色）保持不变；分页仍按块 `data-line` 归属。

## 方案（已选 B）

- **A（弃）**：完全按编辑器呈现——连背景也用编辑器底色，去掉内容主题卡片。与「保留内容主题底」冲突。
- **B（选）**：编辑器排版 + 保留内容主题底。幻灯片正文用编辑器同款字号/行高/标题装饰（`##`/`###`），颜色随内容主题（`--doc-*`），画布/内容底色保持 `--doc-bg`。

## 改动

1. `src/utils/slidePagination.ts`：分页边界 `headingLevel <= 3` → `<= 2`；注释同步（H3 不再起张，作为内容并入）。
2. `tests/slide-pagination.test.mjs`：H3 不再起新张——更新断言（H1/H2/H3 → 2 张，H3 并入 H2 张）。
3. `src/components/editor/SlideMode.tsx`：
   - 去掉 `renderAcksArticleWithVars` 与相关 ACKS 产物（`themed.vars`、`wechatSectionHeading` 覆盖等），改用 `mdToHtml(md, undefined, { lines: true })` 的原生 HTML（含真实 `h1/p/blockquote/pre/table`，`data-line` 保留供分页）。
   - 内容容器 class：`slide-content read-article-body preview-doc` → `slide-content`（去掉 `read-article-body`/`preview-doc`，其排版/装饰与编辑器不同）；保留 `data-content-theme`/`data-theme`。
   - 移除不再使用的 `typographyTheme`/`themeOverrides`/`fineTuning` 等导入（tsc `noUnusedLocals`）。
4. `src/styles/slide-mode.css`：
   - 新增 `.slide-content`（及后代）编辑器同款排版规则：h1/h2/h3（含 `##`/`###` 装饰、强调色短杠）、p、strong、a、blockquote、ul/ol、li/marker、code、pre、hr、table/th/td；颜色/底色用 `--doc-*`（内容主题，自 `.app[data-content-theme]` 级联），字体用 `var(--font-sans)`。
   - 删除已失效的 `.slide-content ... .md-doc/.ms-doc` 覆盖（不再有 ACKS 文章包裹）。

## 大小

小改动。分页逻辑一行边界 + 渲染改走原生 HTML + 幻灯片排版 CSS 对齐编辑器。不动编辑器、不动内容主题、不动导出/预览。

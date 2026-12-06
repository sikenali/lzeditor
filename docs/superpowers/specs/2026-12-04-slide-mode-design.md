# #146 幻灯片模式（阅读模式 → 幻灯片模式）设计

- 日期：2026-12-04
- 状态：待用户批准
- 规模：项目级（新模式 + 标题分页 + PPTX 导出 + 清理阅读模式）

## 意图（Intent）

把模式菜单的【阅读模式】改造成【幻灯片模式】——不再做双联页书本翻页，而是一屏一屏的
标题分页演示（类似 PPT）。用户用它把一篇 Markdown 按标题层级拆成幻灯片演示、并可导出 PPT。

## 目标（Goals）

1. 模式菜单【阅读模式】→【幻灯片模式】（`editorActions.tsx:81`，图标换成演示类）。
2. 每张幻灯片按 **H1/H2/H3 标题层级**切分：一个标题（1/2/3 级）就是一张，显示该标题下
   **直属内容块**（到下一个同级或更高级标题为止）；嵌套子标题各自再成一张，内容不重复。
3. 单屏幻灯片（去掉 `.read-page--left/--right` 双联页、`.read-spine` 书脊、翻页动画）。
4. 幻灯片视觉：
   - 左上角小 **logo**（`/logo.svg`，小尺寸）。
   - 右上角 **「Via by 懒猫编辑器」** 斜置水印（半透明、斜向）。
   - 背景随内容主题（复用 `--doc-bg`，`.app` 根已带 `data-content-theme`）。
   - 字体默认更大（正文基准约 22-26px，标题更大）。
5. 底部 **read-mode-toolbar 基本保留**（布局/字号/上一页/下一页/编辑模式），优化样式；
   在「编辑模式」按钮左侧**新增一个按钮**：切换右下角小窗预览的显隐（**默认隐藏**）。
6. 右下角**小窗预览**：显示下一张幻灯片的 mini 版（缩放），点击可跳到下一页。
7. 导航：键盘 **↑/↓**（原来 ←→）+ 底部「上一页/下一页」按钮；Home/End 到首/末。
8. 导出：移除 `xlsx`，新增 **PPTX**，每张幻灯片 → 一页 PPT（按标题层级组织）。
9. 清理：删除阅读模式的双联页/翻页代码、CSS、测试守卫中对 `'read'` 的引用。

## 非目标（Non-goals）

- 保留双联页书本布局（阅读模式整体移除）。
- 不做「每张按内容量撑满」的高度优先分页（分页主规则是标题层级）。
- 不改其他模式（预览/代码/排版/历史）的行为。

## 反目标（Anti-goals）

- 不改 `appMode` 之外的状态机；不破坏文档切换/保存链路。
- 不引入与现有内容主题、排版主题（ACKS）不一致的渲染。
- 幻灯片内容不得重复、不得丢块（每个内容块恰好归属一张）。

## 约束（Constraints）

- 内容渲染沿用阅读模式同源的 `renderAcksArticleWithVars`（与即时预览/编辑区一致）。
- 内容主题背景：`.read-book`/`.read-page` 已用 `background: var(--doc-bg, ...)`，幻灯片沿用。
- 键盘切换忽略可编辑目标（输入框/textarea/select/contentEditable）——沿用现有逻辑。
- 无文档时不进入幻灯片模式（`activeDocId` 为空则菜单项无反应，现有行为）。

## 方案（Approaches）

- **PPTX 导出**：用户选 **A——新增 `pptxgenjs`**（稳健、快）；B（用 `jszip` 手拼 OOXML）被否。
- **组件**：**新建 `SlideMode.tsx` 替换 `ReadMode.tsx`**，删除阅读模式书本/翻页代码（满足清理要求）。
- **分页模型**（用户确认）：**每个 H1/H2/H3 标题 = 一张幻灯片**，显示该标题的直属内容；
  嵌套子标题各自成张，内容不重复（分块按最近前驱标题归属）。

## 实现细节（How）

### 数据/分页
- 解析 `toc`（`parseMdOutline`）取 H1/H2/H3；按「每个内容块归属最近前驱标题」分块。
- 若某标题的直属内容超过幻灯片高度：**该张内容缩放适配**（`transform: scale()` 或字号压缩），
  保持「一个标题 = 一张」；如仍溢出则该张内可滚（保底）。—— 细节留给实现。
- 复用 `MeasuredBlock` 思路（探针量块高）或直接按块归属分页；不沿用 `spreadCount`（无双联页）。

### 组件（`SlideMode.tsx`）
- 根：`.slide-mode`（替代 `.read-mode-inline.read-mode-book`）。
- 单屏 `.slide-canvas`：左上 logo、右上斜置水印、内容区（`.slide-content`，ACKS 主题化）、
  右下小窗预览（`mini` 缩放下一张）+ 显隐切换按钮。
- 底部 `.read-mode-toolbar`：沿用现有按钮（布局宽度/字号/上一页/下一页/编辑模式）+ 新增
  「小窗预览切换」按钮（在编辑模式左侧）。
- 键盘：↑=上一张，↓=下一张，Home/End 首末；`onFlipEnd` 不再依赖 `read-turn-` 前缀（无翻页动画，
  改为轻量淡入/位移动画，前缀自定义）。
- 目录跳转（`registerOutlineJumper`）：`pageOfLine` 改为「标题所属幻灯片」。

### CSS（`read-mode.css` 重构 / 新增 `slide-mode.css`）
- 移除 `.read-spread`/`.read-page--left/--right`/`.read-spine`/`read-turn-*` 翻页关键帧。
- 新增 `.slide-mode`/`.slide-canvas`/`.slide-logo`/`.slide-watermark`/`.slide-preview-mini` 等。
- 底部工具栏在左导航（`.app.nav-mode-left .read-mode-toolbar`）保持竖排逻辑不变。

### 导出（`ExportDialog.tsx` + `exportService.ts`）
- `EXPORT_FORMATS`：移除 `xlsx` 项，新增 `{ id:'pptx', name:'PPTX', icon:'ri-file-ppt-2-fill', ... }`。
- `exportDocument`：`'pptx'` → `exportPPTX`；`pptxgenjs` 动态 import（与现有 `jszip`/`xlsx` 一致，
  不点导出不加载）。
- `exportPPTX(title, content, slides)`：每张幻灯片 → `addSlide`，标题+内容（文本/图片/表格），
  按 `data-content-theme` 底色。PPT 每页对应一张幻灯片。
- `renderedContent` 跳过图表渲染的列表去掉 `xlsx`、加入 `pptx`（如需）。

### 清理（Cleanup）
- `ReadMode.tsx` → `SlideMode.tsx`（删除或重写）。
- `appMode` 联合类型（`editorStore.ts`、`shared/types.ts`）：`'read'` → `'slide'`。
- `App.tsx`（`appMode==='read'` → `'slide'`）、`modeLayout.ts`、`SidebarOutline.tsx`、
  `editorActions.tsx`（菜单项 + `modeAction`）、`ShortcutSettingsTab.tsx`（快捷键文案）。
- 测试守卫：`ui-persist-fixes.test.mjs`（`.read-mode-toolbar` 动画）、
  `history-panel-single-render.test.mjs`（`appMode !== 'read'`）同步更新。
- `xlsx` 相关（导出项/`exportXLSX`）移除或弃用；如不再用 `xlsx` 依赖可考虑移除。

## 留给实现者（What's left to the builder）

- 幻灯片溢出策略的具体实现（缩放适配 vs 内部滚动）。
- 小窗 mini 预览的缩放方式（CSS transform 缩放 DOM 副本 vs 独立渲染）。
- 水印具体角度/透明度/字号（视觉微调）。
- PPTX 每页的具体排版（标题 + 正文文本框、图片、表格如何映射）。
- 是否完全移除 `xlsx` 依赖（仅当无其他用途）。

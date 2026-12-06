# lzeditor UI 优化 #73–#81 + 复调（67/65/37/56）设计

日期：2026-12-02
状态：待批准
范围：项 73–81 新需求 + 项 67/65/37/56 复调。

## Intent

继续界面打磨。本批：应用标题改懒猫编辑器；编辑/代码/排版/历史模式背景 + 顶栏 + 左导航统一随内容主题；历史记录柱/重播/回滚去 hover 文字；AI 侧边栏与查找替换未打开文档前不可用；左侧导航布局下 hover 文字/子菜单遮挡与显示问题；device-preview-bar 与 read-mode-toolbar 背景统一并右移、高度微调；排版模式大纲点击无响应修复；阅读模式 3D 翻书；大纲跳转强调色闪现高亮（编辑/代码）。

## Goals

- 73：浏览器标签页标题 `LZEditor — AI Markdown Editor` → `懒猫编辑器`。
- 74/80：编辑/代码/排版/历史模式视图背景 + 顶栏 + 左导航背景统一为内容主题底色（`--doc-bg`），切换内容主题一起变。
- 75：去掉历史记录柱 hover 下的文字、重播/回滚按钮的 hover 文字。
- 76：未打开文档前，AI 侧边栏、查找替换按钮可点但无反应（与 55/59 门控一致）。
- 77：左侧导航模式（navMode=left）下，hover 文字（UiTip）与子菜单不被遮挡、完整显示。
- 78：`device-preview-bar` 背景改为与 `read-mode-toolbar` 同款组件（`--bg-code` + 圆角 + 边），高度略小。
- 79：左侧导航模式下，`device-preview-bar` 与 `read-mode-toolbar` 右移显示，不挤压/不换行。
- 81：排版模式下大纲点击无响应——定位并修复（时序/触发顺序问题）。
- 37：阅读模式翻书改为 3D 立体翻页（书脊折页、透视）。
- 56（复调）：点击大纲后目标章节闪现强调色背景（编辑/代码模式）；仍丝滑滚动到该章节。
- 65（复调）：点击含子菜单的选项后，鼠标离开「图标 + 子菜单」区域子菜单即隐藏；现在离开后仍显示。
- 67（复调）：顶栏/左导航 hover 背景改为强调色，且只覆盖图标+文字（不覆盖菜单小圆点），图标+文字在背景中居中。

## Non-goals / Anti-goals

- 不改 `src/vendor/acks/engine/`。
- 不纳入用户并行未提交改动（`LibraryTree.tsx`、`editorStore.ts` 等，若有），不动 `useAI/aiApply`。
- 不改按钮文案/图标本身（78：仅改背景与高度；按钮组件不修改）。

## Constraints

- `tsc --noEmit` 干净；全量 `npm test` 全绿（当前 392 项）。
- LPK 版本 0.9.0；盒子 `192.168.106.141`；`lzc-cli lpk install ... --apk n`。
- 构建前确认工作区仅含本批改动（用户并行改动临时排除或确认已提交）。

## Approaches（每项选定做法与理由）

### 73 标题
- **选**：`index.html` `<title>` → `懒猫编辑器`。
- 理由：用户确认指浏览器标签页标题；应用内品牌文案已统一为懒猫编辑器。

### 74/80 背景统一随内容主题
- **现状**：`--doc-bg` 由 `content-themes.css` 在 `.lzeditor-editor-shell[data-content-theme=…]` 上定义；顶栏/左导航/app-main 不在该作用域内，用固定中性色。
- **选**：把内容主题作用域提升到应用根（`.app` 挂 `data-content-theme` + `data-theme`），让 `--doc-bg` 全局可用；编辑/代码/排版/历史模式视图背景、顶栏、左导航均改用内容主题底色（`--doc-bg` 或派生 token），切换内容主题一起变。
- 理由：统一到同一套纸面底色，符合「都统一、随内容主题切换」；避免多处硬编码背景色。
- 备选：只改模式视图不改 chrome——用户明确选全部统一；否决。

### 75 去 hover 文字
- **选**：历史记录柱的 hover 标签（版本号/`history-bar-label` 之类）与重播/回滚按钮的 title/hover 文案移除或改为无文字提示。
- 理由：用户要求去掉柱体 hover 下文字与重播/回滚 hover 文字。

### 76 AI/查找替换门控
- **选**：`openAI`（LeftNav/Toolbar）、`togglePanel('search')`/`setShowSearch` 加 `showWelcome || activeDocId == null` 门控（可点无反应），与 55/59 一致。
- 理由：与历史/导出/大纲/模式门控统一。

### 77/79 左侧导航布局
- **77**：`rail-nav`/`rail-body` 保持 `overflow:visible`；子菜单与 UiTip 层级/z-index 提升；确认「排版模式」hover 文字与子菜单不被裁剪或遮挡（定位到被遮挡元素并修 z-index/裁剪）。
- **79**：左侧导航模式下 `device-preview-bar`、`read-mode-toolbar` 右移显示（容器改为 flex 右对齐或固定到右侧），不挤压/不换行（`flex-shrink:0` + `white-space:nowrap`）。
- 理由：修布局遮挡与右移，保证样式完整显示。

### 81 排版大纲点击无响应
- **根因待定位**：`SidebarOutline.handleJump` 内容模式走 `document.getElementById(item.id)` / `headingByIndex`；排版模式内容在 `.style-read-acks`（ACKS 渲染），首次打开/内容未渲染或 id 不匹配时点击无目标 → 无滚动。疑似时序：排版内容渲染晚于大纲点击，或 heading id 与 `parseMdOutline` 不一致。
- **选**：让排版模式大纲跳转经 `registerOutlineJumper`（StyleMainPanel 已注册 `scrollToChapter`），点击直接调 jumper（与阅读模式一致），并在内容渲染就绪后补一次 activeTocId；无目标时回退按 index 滚动 `.style-read-acks`。
- 理由：jumper 是最可靠入口；修复时序/触发顺序问题。

### 37 3D 翻书
- **选**：`.read-book`/`.read-spread` 加 3D 透视；左右页绕书脊 `rotateY` 翻页（进入页旋转到 0、离开页旋转离场），带书脊阴影与纸边，过渡用 ease。参考懒猫读书立体翻书。
- 理由：用户明确要 3D 立体翻页（书脊折页）。

### 56 大纲强调色闪现
- **选**：编辑（Milkdown）与代码（CM6）模式点击大纲后，目标章节/行加 `--accent` 背景闪现（约 1s 淡出）。Milkdown：`focus()` 后对目标块 DOM 加临时 class（CSS 动画）；CM6：对目标行加 `cm-line` 高亮 class 或用装饰，短暂后移除。
- 理由：用户确认「点击后短暂闪现强调色」。

### 65 子菜单失焦隐藏
- **选**：`ActionMenu`/`flyout` 在鼠标离开「触发图标 + 弹出子菜单」区域时关闭（现在点击后鼠标离开仍显示）。用 mousemove 判定是否仍在触发/菜单区域，离开即 `close`。
- 理由：用户要求离开区域后子菜单即隐藏。

### 67 hover 背景只盖图标+文字
- **选**：顶栏/左导航按钮 hover 背景改为强调色（`--accent-primary`/派生），且背景只覆盖图标+文字区域（`::before` 内衬或 padding 限定），不覆盖菜单小圆点；图标+文字在背景内居中。
- 理由：用户明确「hover 背景只在图标和文字上显示，不包含小圆点，且居中」。

## Parts of the how（实现要点）

1. `index.html`：`<title>` 改懒猫编辑器。
2. `src/App.tsx` / `src/styles/app.css`：应用根挂 `data-content-theme`/`data-theme`；模式视图与 chrome 用内容主题底色。
3. `content-themes.css`：作用域提升到 `.app`（或新增 `.app[data-content-theme]` 平行规则）。
4. `HistoryPanel.tsx` + `history.css`：去柱体/重播/回滚 hover 文字。
5. `LeftNav.tsx`/`Toolbar.tsx`/`editorActions.tsx`：AI 与查找替换门控。
6. `layout.css`：rail-nav/子菜单 z-index、device-preview-bar/read-mode-toolbar 右移、hover 背景只盖图标+文字。
7. `device-preview.css`/`globals.css`：device-preview-bar 背景同 read-mode-toolbar、高度略小。
8. `SidebarOutline.tsx`/`StyleMainPanel.tsx`：排版大纲跳转经 jumper。
9. `read-mode.css`：3D 翻书。
10. `MilkdownEditorFacade.ts`/`CM6EditorFacade.ts`/`SidebarOutline.tsx`：大纲跳转强调色闪现（编辑/代码）。
11. `editorActions.tsx`（ActionMenu/flyout）：子菜单失焦隐藏。

## 交给构建者

- 81 需在实现时复现并定位根因（时序 vs id 不匹配），以实际表现定修复点。
- 37 3D 翻书需实测过渡；77/79 需实测左侧导航三种模式。

## 验证

- `tsc --noEmit` 干净；全量 `npm test` 全绿。
- 部署后逐项核对（标题、背景统一、去 hover 文字、门控、左侧导航布局、device-preview-bar、排版大纲、3D 翻书、大纲闪现、子菜单失焦、hover 背景）。

## Implementation notes (realized)

- 73：`index.html` `<title>` → 懒猫编辑器。
- 74/80：`data-content-theme` 挂 `.app` 根；`content-theme-sync.css` 加 `.app[data-content-theme=…]`（暗色用 `html[data-theme="dark"]` 判定）定义 `--doc-*` + `--bg-rgb`；`.app`/`.app-left-layout`/`.code-editor-shell`/`.style-main-panel`/`.read-book` 背景改 `var(--doc-bg)`；chrome 玻璃 `rgba(var(--bg-rgb),…)` 随内容主题。
- 75：`.history-bar` 与「回滚/重播」按钮移除 `title`（原生 hover 提示）；`.history-bar-label` 序号保留（常驻，非 hover 文字）。
- 76：LeftNav `togglePanel('outline'|'search')` + `openAI`，Toolbar `openAI` + 查找按钮，均加 `showWelcome || activeDocId==null` 门控（可点无反应）。
- 77：`.app-left-nav` z-index 50→120（高于同级面板 50，低于 search 300/modal），rail hover 文字与子菜单不再被盖。
- 78/79：`.device-preview-bar` 改为 read-mode-toolbar 同款卡片（`--bg-code`+圆角 12px+边框，min-height 36→32px）；`.read-tool-btn` 加 `white-space:nowrap`+`flex-shrink:0` 防挤压/换行。
- 81：`SidebarOutline.handleJump` 排版模式也走 jumper（`useScrollSpy.scrollTo`，程序滚动期间抑制 computeActive，防滚动落点反推覆盖点击目标）。
- 56（复调）：CM6 加 `flashLine` StateField 行 Decoration（`.cm-outline-flash`，900ms 淡出）；Milkdown `setSelection` 对目标块加 `.md-outline-flash`（900ms）。
- 65：`useFlyout` 加 document mousemove，鼠标离开「触发钮+子菜单」包围盒（8px 容差）即关闭。
- 67（复调）：`.toolbar-btn`/`.rail-btn` hover 背景改 `::before` 圆角片（`isolation:isolate` 保证 z-index:-1 停在按钮内），只盖图标+文字、不含小圆点，图标+文字居中；rail 小圆点 `left:calc(100%+2px)`→`+7px` 移到片外。
- 37：`.read-page` 底色改 `var(--doc-bg)`、加投影+内描边；书脊加深槽；翻起页加动态纸边阴影（`read-fold-shadow`，中段最浓）；进入页按方向滑入揭幕（`read-spread-reveal-right/left`）。

# UI 批量调整 #34–#39：设置中心 / 模式切换焦点 / 阅读模式 / 历史面板

日期：2026-12-02
状态：已确认方向（用户已就 34/36/37 拍板；35/38/39 各有一条合理路径）

## 背景

延续 `c62288f`（优化 #19–#29 批量 UI 调整）之后的下一批 UI 打磨。用户列出的六项：

- **34** 去掉外观主题下的「恢复默认」按钮
- **35** settings-subtabs 线框不明显
- **36** 编辑/代码模式切换时章节焦点不一致
- **37** 阅读模式翻书效果参考懒猫读书（仿真翻书）
- **38** 阅读模式工具栏重排（去 label / 控件左移 / 底栏并入中央）
- **39** 历史面板预览背景随内容主题变化

## 逐项方案

### 34 — 移除「恢复默认」入口（用户拍板：整块移除）

`SettingsDialog.tsx` 的 `ThemeSettingsView` 有两条 reset 入口，均指向同一个确认弹框：

1. `page-header-card` 里的按钮（:211-214）——但 `settings-panel-content .page-header-card` 是
   `display:none`（settings-dialog.css:1433），恒不可见。
2. 「外观主题」标题行右侧的可见按钮（:224-232，正是用户贴的 `margin-left:auto; height:32px` 那个）。

去掉可见按钮后，整个 reset 流程再无入口。按用户确认，**整块移除**：

- 删 `confirmReset` state、`resetAll` 函数、可见按钮、page-header-card 里的按钮、确认弹框
  `UiModal`（:338-354）。
- `useSettingsStore` 仍在 `ThemeSettingsView` 顶层使用（`useSettingsStore()`），import 保留。
- `.page-reset-button` CSS 类保留（`ModelSettingsTab.tsx:309` 的 `resetForm` 仍用它）。

### 35 — settings-subtabs 线框更明显

`settings-dialog.css:659-669` 目前 `border: 0.6px solid var(--color-border-soft)`（#E8EDF4）叠在
`--color-bg-secondary`（#EEF2F7）上，几乎看不出轮廓。改为：

- 容器：`border: 1px solid var(--color-border)`（#D4DEEB），保留圆角与内边距。
- 激活项 `settings-subtab.active`：把外圈描边从 `0 0 0 0.6px var(--accent-a30)` 提到
  `0 0 0 1px var(--accent-a30)`，让当前页签边界清晰。

### 36 — 编辑/代码模式切换焦点一致（用户拍板：现状完全没恢复）

**根因**：两种编辑器挂载时已用 `store.cursorPosition` 恢复光标行（CodeEditor.tsx:102-107、
MilkdownEditor.tsx:84-88），但 Milkdown 的光标跟踪不可靠（SidebarOutline.tsx:117 注释
「Milkdown 不回报 cursorPosition」）。Milkdown 的 `onSelectionChange` 收到的是 **ProseMirror
偏移**（MilkdownEditorFacade.ts:582-585 直接透传 `sel.from/to`），却被当作**源码偏移**喂给
`lineColFromSource`（MilkdownEditor.tsx:93）——WYSIWYG 文档没有 `# `/`- ` 等标记，PM 偏移比
源码偏移小，算出的行号偏小甚至为 1，于是 `if (cursor?.line > 1)` 常为假 → 不恢复。

**修复（两条，互相兜底）**：

1. **切换瞬间捕获**（主修复，最稳）：`editorStore.setAppMode` 里在切换前用当前活跃 facade
   读一次真实选区并换算行号，覆写 `cursorPosition`。`getSelection()` 在 CM6 是源码偏移、在
   Milkdown 经 `posToSourceOffset` 已是源码偏移，两种模式下 `lineColFromSource(text, sel.from)`
   都正确。挂载恢复逻辑（读 `cursorPosition`）随之可靠。
2. **修正 Milkdown 光标跟踪**（顺带修状态栏行列）：MilkdownEditor 的 `onSelectionChange`
   回调改用 `facade.getSelection()?.from`（源码偏移）而非原始 `sel.from` 换算行列，让编辑模式下
   Footer 的「行 X 列 Y」与大纲当前节实时准确。

恢复时同时调用 `facade.setSelection(off, off)` + `facade.focus()`（CodeEditor 已如此；给
MilkdownEditor 补 `focus()`），让焦点行滚到可视区顶部，两种模式观感一致。

### 37 — 仿真翻书（用户拍板）

当前动画（read-mode.css:400-437）：整页绕书脊 `rotateY(±90deg)` + **留守页淡出** + **新页从侧边
滑入**。改为更接近懒猫读书的「仿真翻书」：

- **翻动页**：绕书脊边（`transform-origin` 取书脊侧）`rotateY 0 → ±90deg`，`backface-visibility: hidden`，
  `opacity` 保持 1（不再中途淡出）；叠加一条**纸边渐变阴影**（`::after`，近书脊侧压暗、向外渐隐），
  模拟纸页抬起的厚度与受光。
- **留守页**：不再常驻不动——翻动页完全转走前快速淡出（~120ms），让位给新一版的对应页。
- **进入页**：不再从侧边滑入，改为**静置在被翻页之下**（z-index 更低）仅轻微淡入（opacity 0.75→1），
  随翻动页转过 90° 被自然揭示。
- 时长沿用 `--t-slow`（~400ms），缓动 `cubic-bezier(0.25, 0.1, 0.25, 1)`（ease-in-out 型）。
- 只动 `transform`/`opacity`（合成层）；`prefers-reduced-motion` 仍跳过动画直接换页（现有逻辑保留）。

方向对称：`r-dir-1`（下一页）翻右页绕左脊；`r-dir-neg1`（上一页）翻左页绕右脊。

### 38 — 阅读模式工具栏重排

`ReadMode.tsx:312-384`：

- 删 `<span className="read-mode-label">`（文档标题不再显示）。
- `read-mode-controls` 保留「布局宽度 / 缩小 / 放大」3 个控件（含中间字号值），**移到左侧**；
  删「目录」按钮。大纲仍由主界面「大纲」按钮（Toolbar / LeftNav / Footer）切换 `showOutline`，
  阅读模式下的 SidebarOutline 照常渲染（App.tsx 已按 `showOutline` 挂载），无需额外改动。
- 底部 `read-book-footer` 精简为「◀ 上一页」+ 小圆点 +「下一页 ▶」两个按钮，**移入工具栏中央**；
  底栏的页码指示（`read-page-indicator`）与进度点/进度条去掉（`totalSpreads/spread` 仍用于按钮
  disabled）。
- 工具栏改 `grid-template-columns: 1fr auto 1fr`：左格 `justify-content:flex-start`（控件），
  中格居中（翻页按钮），右格 `justify-self:end`（编辑模式退出钮）。`.read-book` 去掉页脚子节点后
  书场景占满剩余高度。

### 39 — 历史面板背景随内容主题

`HistoryPanel.tsx:210` 的 `.history-scroll-area` 目前 `background: var(--background)`（app 表面色）。
要同编辑区一样用内容主题的 `--doc-bg`：

- HistoryPanel 读 `useSettingsStore` 的 `contentTheme` 与 `resolveTheme(appTheme)`，给
  `.history-scroll-area` 加 `data-content-theme` 与 `data-theme`。
- `content-theme-sync.css` 的「表面色重定向」块（:115-135）把选择器扩展为
  `.history-scroll-area[data-content-theme]`，使其 `background: var(--doc-bg)` 并重映射
  `--background/--text-* /--border-*` 等；`.history-preview-doc` 内容经变量继承自动随主题，
  无需逐个覆盖元素级规则（其本身用 `var(--text-heading)` 等，已被祖先重映射）。

## 文件改动

| 文件 | 改动 |
| --- | --- |
| `src/components/panels/SettingsDialog.tsx` | 34：删 reset 入口/弹框/state |
| `src/styles/settings-dialog.css` | 35：subtabs 线框加强 |
| `src/store/editorStore.ts` | 36：`setAppMode` 切换前捕获光标行 |
| `src/components/editor/MilkdownEditor.tsx` | 36：onSelectionChange 用源码偏移；恢复补 `focus()` |
| `src/components/editor/CodeEditor.tsx` | 36：无需改（已恢复）；如依赖项变化微调 |
| `src/components/editor/ReadMode.tsx` | 37 动画类不变；38 工具栏重排 |
| `src/styles/read-mode.css` | 37 翻页动画重做；38 footer/工具栏样式 |
| `src/styles/globals.css` | 38：`read-mode-toolbar`/`read-mode-controls` 布局 |
| `src/components/panels/HistoryPanel.tsx` | 39：加 data-content-theme/data-theme |
| `src/styles/content-theme-sync.css` | 39：选择器扩展 `.history-scroll-area` |

## 验收

1. 外观主题下无「恢复默认」按钮，且无残留不可达的 reset 逻辑（确认弹框不再触发）。
2. settings-subtabs 容器与激活页签的描边在浅/深色下都清晰可辨。
3. 编辑模式把光标点在第 N 行 → 切代码模式，光标落在同一行且滚入可视区；反方向同样成立；
   Footer 的「行 X 列 Y」在编辑模式下与真实光标一致。
4. 阅读模式翻页：翻动页带纸边阴影绕书脊转过 90°，新页静置其下被揭示，留守页不突兀消失；
   连点翻页无节点重复/丢失；`prefers-reduced-motion` 下直接换页。
5. 阅读模式工具栏：左侧 3 控件，中央「上一页 · 下一页」，右侧「编辑模式」；无文档标题、
   无目录按钮；大纲仍可从主界面按钮呼出；底栏页码/进度已移除。
6. 历史面板预览背景随内容主题（纸张/石板/森林）与亮/暗切换，与编辑区底色一致。

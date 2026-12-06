# 设计：三项 UI 微调（#72 文档库删除 / #45 编辑区滚动条 / #32 AI 模式 tag）

日期：2026-12-02
状态：待评审

## 意图与为什么

- **#72** 文档库每个文档条目目前只在「当前打开的文档」上显示重命名图标（非 hover）；没有删除。改为：hover 才显示操作组；在编辑图标前新增删除图标，点击可删除该 md。`LibraryTree` 在侧栏与弹框共用，加按钮两边自动一致。
- **#45** 编辑/代码模式下 `App.tsx:522` 硬编码 `hideEditorRail = true`，编辑器 rail 不渲染；`SidebarPreview` 的 rail 又被 `.scroll-rail--hidden` 隐藏——当前一条 rail 都不显示。改为：编辑器右缘显示唯一一条 `scroll-rail--preview` 窄轨；预览面板不再显示自身 rail；滚动仍整体同步。
- **#32** `AIPanel` 现有两行：`ai-chat-quick-actions`（6 个动作 tag）+ `ai-chat-modes`（4 个模式，图标+文字）。改为：只保留 6 个动作 tag 一行不换行、字号调小；删除 4 模式行。

## 目标 / 非目标

- 目标：三处 UI 行为正确、可构建、测试不回归。
- 非目标：#72 不做多选/批量删除；#45 不改滚动同步算法；#32 不改 AI 动作逻辑本身。

## 约束

- 内置（builtin）文档（readme）不可删；删除当前文档后自动切到相邻文档。
- 删除需二次确认（沿用设置里删除密钥的确认样式）。
- scroll rail 复用现有 `.scroll-rail--preview` 样式（编辑器内已 `top:10px` 归位）。
- #32 复用现有 `ai-chat-quick-actions` 行，删除 `ai-chat-modes` 行及其 CSS。

## 方案（已与用户确认）

1. **#72** `LibraryTree` 文档条目：hover 显示操作组（编辑+删除）；删除图标在编辑图标前；点击 → 确认弹窗 → `store.deleteDoc(id)`。新增 `deleteDoc`：从 `docs`/`docsMd`/localStorage 移除，若是当前文档则切相邻文档，`saveCatalog`。`builtin` 文档不渲染删除按钮。
2. **#45** `App.tsx` 把 `hideEditorRail` 改为 `false`（编辑/代码模式编辑器始终显示 rail）；`SidebarPreview` rail 保持 `scroll-rail--hidden`（仍挂载以隐藏 `.sidebar-scroll` 原生滚动条，仅视觉隐藏）。
3. **#32** 删除 `AIPanel` 的 `ai-chat-modes` 行（4 模式）；保留 `ai-chat-quick-actions`（6 tag）；CSS 改 `flex-wrap: nowrap`、字号调小，单行不换行。清理 `ai-chat-mode` 相关样式。

## 留给实现者

- 具体 CSS 数值（字号、间距）。
- 确认弹窗实现方式（复用 UiButton 或轻量 confirm）。

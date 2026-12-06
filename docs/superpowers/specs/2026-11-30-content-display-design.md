# 设计：编辑器内容显示对齐 lzeditor（内容主题 + 渲染保真核验）

- 日期：2026-11-30
- 范围：`src/store/settingsStore.ts`、`src/shared/types.ts`、`src/components/panels/SettingsDialog.tsx`、`src/components/editor/MilkdownEditor.tsx`、`src/additional/milkdown/lzeditorPreview.tsx`
- 参照源：`/tmp/opencode/lzeditor`（v1.4.9-rc.2，只读，仅作拷贝/对照来源）

## 意图与为什么

用户要求 **Milkdown 编辑器里面的 md 内容显示与 lzeditor 一模一样**，其余已实现功能不变。lzeditor 的内容显示由**内容主题**（paper/slate/forest）与一致的渲染管线驱动。当前 lzeditor 编辑器硬编码 `data-content-theme="paper"`、预览硬编码 `data-content-theme="slate"`，设置里无任何内容主题开关，无法切换、无持久化，且编辑器与预览主题不一致。

**用户最终确认的范围**：① 内容主题选择器（paper/slate/forest + 持久化 + 编辑器/预览/阅读一致）＋ ② 逐块核验内容渲染保真并修偏差。**其余功能（工具栏/面板/AI/源码模式等）一律不动。**

**「主题同步到更多地方」的具体含义**：项目有两套主题系统——编辑区用 lzeditor 内容主题（`data-content-theme` → `--doc-*`），预览（`SidebarPreview`）与阅读模式（`ReadMode`）走 `mdToHtml` + 排版主题（`typographyTheme`），是另一套。本次让 `contentTheme` 成为**唯一内容显示主题来源**，把同一套 paper/slate/forest 调色板应用到编辑区 + 预览 + 阅读模式；只落在主题 token / CSS 层，不改渲染逻辑。

## 目标 / 非目标 / 反目标

**目标**
1. 新增 `contentTheme` 设置（`'paper' | 'slate' | 'forest'`，默认 `'paper'`），持久化到 localStorage。
2. 在「主题设置」新增「内容主题」选择器（3 选 1 卡片）。
3. `MilkdownEditor` shell 统一读 `contentTheme` 设置（替换硬编码 `"paper"`）。
4. 同一套 `contentTheme` 同步到预览（`SidebarPreview`）与阅读模式（`ReadMode`）的内容层，让三处内容显示一致。
5. 三种内容主题在亮/暗两种 app 外观下都正确激活 `--doc-*` token。
6. 逐块核验 Milkdown 内容渲染保真，修正与 lzeditor 的偏差。

**非目标**：编辑交互层（斜杠菜单、块手柄、格式栏、右键菜单、折叠、表格/图片编辑工具）——按用户拍板不做。AI 聊天/评论层——项目已有自己的 AI 面板，不做。

**反目标**
- 不破坏源码模式（CodeMirror）、预览/阅读/排版/历史模式的**渲染逻辑**（只动主题 token / CSS 层）。
- 不回归项目自身的外观主题（parchment/dark chrome）与强调色。
- 不把 vendored CSS 回退成参照版（会破坏 app 的 `.lzeditor-editor-shell` 作用域适配）。
- 不改变 `mdToHtml` 渲染管线与排版主题（`typographyTheme`）的语义——内容主题只是叠加的调色板层。

## 约束

- vendored `content-themes.css` 已做作用域适配（`.lzeditor-editor-shell[data-content-theme=…]` 复合选择器），**继续沿用**，不回退参照版。
- lzeditor 把 `data-content-theme` 设在 `<html>`；lzeditor 已适配为设在 shell div 上——**保持 shell 机制**。
- vendored CSS 仅支持 paper/slate/forest 三个主题（无 prism、无 "default" 空主题），选择器只暴露这三个。

## 方案（Approaches）

内容主题选择器只有一种合理做法：**在现有 settingsStore 加设置项 + 在 ThemeSettingsView 加选择器 + 两个外壳读设置替换硬编码**。替代方案均不成立：
- 复用现有 `theme`（parchment/dark）驱动内容主题——它是 app 外观主题，与内容主题正交，混用会失去「编辑器内容主题独立于应用外观」的能力，且 lzeditor 两者独立。
- 只在编辑器侧做、预览不动——违背「编辑器与预览一致」目标。
- 回退参照版 CSS 再设 `<html>` 属性——破坏既有作用域适配与 `--doc-*` 令牌接线。

渲染保真核验（目标 5）是验证型工作：内核渲染管线已 vendored，逐块确认无偏差即可；有偏差则修。

## 怎么实现

1. `shared/types.ts`：`SettingsState` 加 `contentTheme: 'paper' | 'slate' | 'forest'`。
2. `settingsStore.ts`：`DEFAULT_SETTINGS` 加 `contentTheme: 'paper'`；持久化走既有订阅（自动落盘 `lzeditor-settings`），无需迁移（新字段默认值对老存档无害）。
3. `SettingsDialog.tsx` `ThemeSettingsView`：在「外观主题」区块后加「内容主题」区块，3 张 `theme-preview-card`（paper/slate/forest），点选 `u('contentTheme', id)`，即时生效。
4. `MilkdownEditor.tsx`：从 settingsStore 读 `contentTheme`，shell 的 `data-content-theme` 由硬编码 `"paper"` 改为该设置；保留 `data-theme` 镜像与 `--doc-bg` 钉死。
5. 预览（`SidebarPreview`）与阅读模式（`ReadMode`）：给其内容容器加一个由 `contentTheme` 驱动的类/属性（如 `data-content-theme`），并把 paper/slate/forest 的 `--doc-*` 调色板 token 应用到这些容器（复用 content-themes.css 的调色定义，新增作用域选择器；不改 `mdToHtml` 渲染与排版主题语义）。
6. 三种主题 × 亮/暗：用 MutationObserver 已有的 `data-theme` 镜像路径，确认三者 dark/light 均激活（依赖 `.lzeditor-editor-shell:not([data-theme="light"])[data-content-theme=…]` 与 `[data-theme="dark"][data-content-theme=…]` 复合选择器）。
7. 渲染保真核验：构造一份覆盖全部块类型的样例 md（标题 1–6、有序/无序/任务列表、引用、分隔线、行内粗斜删除线上标下标行内码、表格、围栏代码块、图片、链接、公式、Mermaid、GitHub 告警框、TOC、脚注、wiki 链接、frontmatter、HTML 标签），在 Milkdown 编辑区渲染，逐一与 lzeditor 行为/视觉对照，修正偏差。

## 留给实现者

- 内容主题选择器的文案（中文标签）与样式复用既有 `theme-preview-card` / `settings-section`。
- 预览/阅读模式的内容主题作用域：确认它们各自的内容容器类名，选择不破坏既有 `typographyTheme` 的注入方式。
- `contentTheme` 是否也写入导出 HTML 的 `data-content-theme`（与导出主题一致）——暂不做，除非核验发现导出与 lzeditor 不一致。

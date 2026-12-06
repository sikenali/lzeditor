# 左侧导航模式 UI 优化（#60–#67）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: 使用 superpowers:executing-plans 逐任务实施。步骤用 checkbox（`- [ ]`）追踪。

**Goal:** 修复左侧导航（navMode='left'）模式下 8 个 UI 布局/交互问题（#60–#67），使左模式与顶栏模式行为一致、比例协调。

**Architecture:** 纯 CSS + JSX 微调。面板重排（App.tsx 左布局）、历史按钮加 noDoc 门控、移除 rail 顶部 logo、设备框改 aspect-ratio、rail 子菜单 z-index 提到 tooltip 之上、`.sidebar-scroll` 直接隐藏原生滚动条、rail/toolbar 按钮 hover 背景统一为强调色。

**Tech Stack:** React + TypeScript + 原生 CSS。

**Spec:** 用户需求清单（#60–#67，本会话对话记录）。

## Global Constraints

- `tests/` 在 `.gitignore` 中：测试文件改动不会被 git 跟踪，仅本地运行验证。
- 强调色 = `--color-primary`（#00D4AA），hover 文字 = `--color-on-primary`（#0A1628）。
- 设备框比例：iPhone 375/844、Android 360/800、iPad 768/1024。
- 并行进程可能在提交，提交前先 `git status` 确认工作树。

## Review Focus

- 未打开 md 时点「历史」必须无反应（不得显示「暂无历史记录」空面板）。
- 左模式下文档库面板必须显示在 rail 右侧（不得出现在最右 360px 右栏）。
- 左模式下大纲面板必须显示在 rail 右侧（不得在 rail 左侧）。
- rail 含子菜单按钮的 hover 气泡不得盖住展开的子菜单。
- 设备框（iPhone/Android）高度不得被竖向拉长，须保持真实机型比例。

---

### Task 1: #60/#61 面板重排（App.tsx + modeLayout.ts + layout.css）

**Files:**
- Modify: `src/App.tsx`（leftLayout 574–615 行）
- Modify: `src/utils/modeLayout.ts`（shouldShowRightPanel 37–45 行）
- Modify: `tests/mode-layout.test.mjs`（50–53 行断言）

**Interfaces:**
- Consumes: `shouldShowRightPanel(opts)` 现有签名。
- Produces: `shouldShowRightPanel({ appMode, showRightPreview })`（去掉 showLibrary）。

- [ ] **Step 1: 修改 `modeLayout.ts` 的 `shouldShowRightPanel`——去掉 `showLibrary`**

条件由 `(showRightPreview || showLibrary || appMode === 'style')` 改为 `(showRightPreview || appMode === 'style')`；参数列表去掉 `showLibrary`。

- [ ] **Step 2: 修改 `App.tsx` leftLayout——库/纲移到 rail 右侧**

- `.app-left-body` 内顺序改为：`[.app-left-nav] → [showLibrary && <LibraryPanel sidebar>] → [showOutline && .app-outline-panel] → [center] → [right-panel]`
- 右侧 `.app-right-panel` 内 `showLibrary ? <LibraryPanel sidebar/>` 分支删除（右栏只剩 style / preview）
- 右栏调用改为 `shouldShowRightPanel({ appMode, showRightPreview })`（去掉 showLibrary）
- 左布局新增加 `{showLibrary && <LibraryPanel sidebar className={libraryClosing ? 'closing' : ''} />}`

- [ ] **Step 3: 更新 `tests/mode-layout.test.mjs`**

`shouldShowRightPanel({appMode:'edit', showRightPreview:false, showLibrary:true})` 断言由 `true` 改为 `false`，消息改为「编辑模式 + 无预览（库已移到左栏）→ 不渲染右栏」。

- [ ] **Step 4: 运行测试验证**

Run: `node --import tsx --test tests/mode-layout.test.mjs`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/App.tsx src/utils/modeLayout.ts
git commit -m "fix(style): #60/#61 左模式文档库/大纲面板移到 rail 右侧"
```

### Task 2: #62/#63 历史 noDoc 门控 + 移除 rail logo（LeftNav.tsx + layout.css）

**Files:**
- Modify: `src/components/layout/LeftNav.tsx`（toggleMode 62–67 行、rail-top 111–117 行）
- Modify: `src/styles/layout.css`（rail-top 1622–1628、rail-logo 1629–1642）
- Modify: `tests/nebula-surface.test.mjs`（17 行 rail-logo 断言）

**Interfaces:**
- Consumes: `useEditorStore` 的 `showWelcome`/`activeDocId`。

- [ ] **Step 1: `LeftNav.tsx` 的 `toggleMode` 加 noDoc 门控**

`mode === 'history'` 且 `(st.showWelcome || st.activeDocId == null)` 时 `return`（不切模式）。

- [ ] **Step 2: `LeftNav.tsx` 删除 `.rail-top` logo 块（111–117 行）**

整个 `<div className="rail-top">…</div>` 移除。

- [ ] **Step 3: `layout.css` 删除 `.rail-top`/`.rail-logo`/`.rail-logo-img` 规则（1622–1642 行）**

同时把 `.rail-nav` 的 `padding` 从 `8px 0 6px` 调小到 `4px 0 6px`（顶部收拢，整体上移）。

- [ ] **Step 4: 更新 `tests/nebula-surface.test.mjs`——移除 `.rail-logo` 断言**

删除 `assert.match(layout, /\.rail-logo[^{]*\{[^}]*var\(--font-display\)/...)` 行（logo 已移除）。

- [ ] **Step 5: 运行测试验证**

Run: `node --import tsx --test tests/nebula-surface.test.mjs`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add src/components/layout/LeftNav.tsx src/styles/layout.css
git commit -m "fix(style): #62 历史按钮无文档时无反应 + #63 移除左导航 logo 并上移"
```

### Task 3: #64 设备框 aspect-ratio（device-preview.css + panels.css）

**Files:**
- Modify: `src/styles/device-preview.css`（`.device-frame` 131–138 行）
- Modify: `src/styles/panels.css`（`.device-frame-host` 790–794 行）

**Interfaces:**
- Consumes: `.device-frame` 的 `data-platform` 属性（DeviceFrame.tsx 已有）。

- [ ] **Step 1: `.device-frame` 改 `height:auto` + `aspect-ratio`**

`height: 100%` → `height: auto; aspect-ratio: var(--device-aspect, 375/844); max-height: 100%`；去掉 `margin: 0 auto`（由宿主 flex 居中）。新增平台比例规则：
```css
.device-frame[data-platform='iphone'] { --device-aspect: 375/844; }
.device-frame[data-platform='android'] { --device-aspect: 360/800; }
.device-frame[data-platform='ipad'] { --device-aspect: 768/1024; }
```

- [ ] **Step 2: `.device-frame-host` 改 flex 居中**

在 `panels.css:790-794` 追加 `display: flex; align-items: center; justify-content: center;`。

- [ ] **Step 3: 运行测试验证（设备框 JS 逻辑不变）**

Run: `node --import tsx --test tests/device-preview.test.mjs tests/device-components.test.mjs`
Expected: PASS

- [ ] **Step 4: 提交**

```bash
git add src/styles/device-preview.css src/styles/panels.css
git commit -m "fix(style): #64 设备框按真实机型比例适配页面高度"
```

### Task 4: #65/#67 rail 子菜单 z-index + hover 强调色（layout.css）

**Files:**
- Modify: `src/styles/layout.css`（toolbar-btn:hover 105 行、rail-btn:hover 1689–1693、新增 rail-nav 子菜单规则）
- Modify: `tests/toolbar-btn-design.test.mjs`（13 行 hover 背景断言）

**Interfaces:**
- Consumes: `--color-primary`、`--color-on-primary`、`--z-popover`/`--z-tooltip` token。

- [ ] **Step 1: `.rail-nav .toolbar-submenu` 加 `z-index: 9999`**

新增规则（匹配顶栏 `.app-left-toolbar .toolbar-submenu` 的模式）：
```css
.rail-nav .toolbar-submenu { position: fixed !important; z-index: 9999; }
```

- [ ] **Step 2: `.rail-btn:hover` / `.toolbar-btn:hover` 背景统一为强调色**

`.rail-btn:hover, .rail-btn.active`：`background: var(--color-primary); color: var(--color-on-primary)`。
`.toolbar-btn:hover`：`background: var(--color-primary); color: var(--color-on-primary)`（保留 `translateY(-1px)`）。
`.toolbar-btn.active` 保留 `--color-primary-soft`（激活态不变）。

- [ ] **Step 3: 更新 `tests/toolbar-btn-design.test.mjs`**

13 行 `.toolbar-btn:hover` 背景断言由 `var(--color-bg-secondary)` 改为 `var(--color-primary)`；新增 `.toolbar-btn:hover` 颜色断言 `color: var(--color-on-primary)`。

- [ ] **Step 4: 运行测试验证**

Run: `node --import tsx --test tests/toolbar-btn-design.test.mjs tests/toolbar-hover-labels.test.mjs`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/styles/layout.css
git commit -m "fix(style): #65 rail 子菜单层级高于 hover 气泡 + #67 hover 背景统一强调色"
```

### Task 5: #66 即时预览滚动条（scroll-rail.css）

**Files:**
- Modify: `src/styles/scroll-rail.css`（新增 `.sidebar-scroll` 隐藏原生滚动条）

**Interfaces:**
- Consumes: `.sidebar-scroll`（SidebarPreview 滚动容器）。

- [ ] **Step 1: `.sidebar-scroll` 直接隐藏原生滚动条**

在 scroll-rail.css 新增（不依赖 ScrollRail JS 挂 `rail-scroller`）：
```css
.sidebar-scroll { scrollbar-width: none; -ms-overflow-style: none; }
.sidebar-scroll::-webkit-scrollbar { width: 0; height: 0; display: none; }
```

- [ ] **Step 2: 运行测试验证**

Run: `node --import tsx --test tests/rail-markers.test.mjs tests/scrollsync.test.mjs`
Expected: PASS

- [ ] **Step 3: 提交**

```bash
git add src/styles/scroll-rail.css
git commit -m "fix(style): #66 即时预览原生滚动条与顶栏一致隐藏"
```

---

## 最终验证

- [ ] **全部任务完成后**：`npx tsc --noEmit`（无错误）、`npm run test`（除并行进程相关既有失败外通过）、`npm run build`（成功）。

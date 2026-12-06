# UI 批量调整 #34–#39 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 应用 6 项 UI 打磨：移除设置恢复默认入口、加强 settings-subtabs 线框、修复编辑/代码模式切换焦点、阅读模式仿真翻书、阅读模式工具栏重排、历史面板背景随内容主题。

**Architecture:** 全部改动为源码级结构性调整（TSX/TS/CSS + 结构测试）。模式切换焦点在 `editorStore.setAppMode` 切换瞬间从活跃 facade 捕获真实光标行（两模式 `getSelection()` 均为源码偏移），并修正 Milkdown 光标跟踪。阅读模式翻页只改 CSS keyframes，不改分页引擎。内容主题背景通过给历史预览容器加 `data-content-theme` 复用既有 `--doc-*` 调色板。

**Tech Stack:** React 19 + zustand 4 + TypeScript + CSS（tokens）。测试为 `node --import tsx --test tests/*.test.mjs` 源码结构断言。

**Spec:** `docs/superpowers/specs/2026-12-02-read-history-settings-polish-design.md`

## Global Constraints

- 不改分页引擎（`src/utils/pagination.ts`）、不改 `EditorFacade` 契约、不改 `content-themes.css`（vendored，被强制 scoped）。
- 内容主题调色板只经 `content-theme-sync.css` 复制（两处须同步的注释保留）。
- 每个 task 结束跑 `npm run typecheck && npm test`（全量门禁）；e2e（`tests/e2e/`）需整包构建+浏览器，不在本环境跑，但源码断言必须保持一致。
- 遵循既有注释/命名风格；不引入新依赖。

## Review Focus

- 光标在首行（line 1）时切换模式：不应滚动/跳动（现有 `if (line > 1)` 守卫保留）。→ Task 3 断言守卫仍在。
- `prefers-reduced-motion: reduce` 下翻书：跳过动画直接换页（`animation: none !important` 保留）。→ Task 4 断言该媒体块仍在。
- 快速连点翻页：不产生节点重复/丢失（leaving 靠 animationend 摘除，保留）。→ Task 4 断言 `onFlipEnd` 仍按 `read-turn` 前缀摘除 leaving。
- 历史面板空状态（无版本）：背景仍随内容主题（空状态也在 `.history-scroll-area` 内）。→ Task 6 断言容器带 data-content-theme。
- 移除恢复默认后设置中心仍有其它可点项（模型设置页 `page-reset-button` 保留）。→ Task 1 断言 CSS 类仍在。

---

### Task 1: 移除恢复默认入口（#34）

**Files:**
- Modify: `src/components/panels/SettingsDialog.tsx`（ThemeSettingsView 内 confirmReset/resetAll/两处按钮/确认弹框）
- Test: `tests/pages-buttons.test.mjs`
- Test: `tests/e2e/full-feature-audit.mjs`、`tests/e2e/verify-new-features.mjs`（e2e 一致性，不本地运行）

**Interfaces:**
- Consumes: 无（独立 UI 移除）
- Produces: `ThemeSettingsView` 不再含 `恢复默认`、`confirmReset`、`resetAll`、`恢复默认设置` 字样；`.page-reset-button` CSS 类保留（ModelSettingsTab 仍用）。

- [ ] **Step 1: 更新结构测试为「已移除」**

在 `tests/pages-buttons.test.mjs` 的 SettingsDialog 断言处，把
`for (const t of ['设置中心', '恢复默认设置', '自定义颜色'])` 改为
`for (const t of ['设置中心', '自定义颜色'])`，并追加
`assert.doesNotMatch(sd, /恢复默认/, '设置中心不得再有恢复默认入口')`。

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/pages-buttons.test.mjs`
Expected: FAIL（`恢复默认设置` 断言仍在源码中 → `恢复默认` 不匹配 `doesNotMatch` 报错）。

- [ ] **Step 3: 实现移除**

在 `src/components/panels/SettingsDialog.tsx` 的 `ThemeSettingsView`：
删 `const [confirmReset, setConfirmReset] = useState(false)`、`resetAll` 函数、
`page-header-card` 内的 reset 按钮（:211-214）、「外观主题」标题行内的可见按钮（:224-232）、
底部的 `UiModal`（confirmReset 确认弹框，:338-354）。
`useState` 仍被其它地方使用则保留 import；`useSettingsStore` 仍在顶层调用，保留。

- [ ] **Step 4: 跑测试确认通过**

Run: `node --import tsx --test tests/pages-buttons.test.mjs tests/settings-structure.test.mjs`
Expected: PASS。

- [ ] **Step 5: 同步 e2e 一致性（不本地运行）**

`tests/e2e/full-feature-audit.mjs`：删除 :287-292 的「恢复默认生效」点击块。
`tests/e2e/verify-new-features.mjs`：删除 :66-75 的「恢复默认需确认」块。
保持文件可读（不删行号引用）。

- [ ] **Step 6: 全量门禁 + 提交**

Run: `npm run typecheck && npm test`
Expected: PASS。

```bash
git add src/components/panels/SettingsDialog.tsx tests/pages-buttons.test.mjs tests/e2e/full-feature-audit.mjs tests/e2e/verify-new-features.mjs
git commit -m "feat(settings): 移除主题设置恢复默认入口 (#34)"
```

---

### Task 2: settings-subtabs 线框加强（#35）

**Files:**
- Modify: `src/styles/settings-dialog.css`（:659-669 容器 + :692-697 激活项）
- Test: `tests/settings-structure.test.mjs`

**Interfaces:**
- Consumes: 无
- Produces: `.settings-subtabs` 容器 `border: 1px solid var(--color-border)`；`.settings-subtab.active` 外圈 `1px`。

- [ ] **Step 1: 加结构断言**

在 `tests/settings-structure.test.mjs` 末尾：
```js
const settingsCss = read('src/styles/settings-dialog.css')
const subtabs = settingsCss.match(/\.settings-subtabs\s*\{[\s\S]*?\}/)?.[0] ?? ''
assert.match(subtabs, /border:\s*1px\s+solid/, 'subtabs 容器线框必须 1px 可见')
const active = settingsCss.match(/\.settings-subtab\.active\s*\{[\s\S]*?\}/)?.[0] ?? ''
assert.match(active, /0 0 0 1px/, '激活页签外圈必须 1px')
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/settings-structure.test.mjs`
Expected: FAIL（当前是 `0.6px`，不匹配）。

- [ ] **Step 3: 实现**

`settings-dialog.css`：`.settings-subtabs` 的 `border: 0.6px solid var(--color-border-soft)` →
`border: 1px solid var(--color-border)`；`.settings-subtab.active` 的
`box-shadow: 0 0 0 0.6px var(--accent-a30)` → `0 0 0 1px var(--accent-a30)`。

- [ ] **Step 4: 跑测试确认通过**

Run: `node --import tsx --test tests/settings-structure.test.mjs`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/styles/settings-dialog.css tests/settings-structure.test.mjs
git commit -m "style(settings): subtabs 线框加强可见性 (#35)"
```

---

### Task 3: 编辑/代码模式切换焦点一致（#36）

**Files:**
- Modify: `src/store/editorStore.ts`（`setAppMode` 切换瞬间捕获光标行）
- Modify: `src/components/editor/MilkdownEditor.tsx`（onSelectionChange 源码偏移；恢复补 focus）
- Test: `tests/mode-boundary.test.mjs`

**Interfaces:**
- Consumes: `getEditorFacade()`（facade/registry）、`lineColFromSource`（utils/textStats）—— 均为既有导出。
- Produces: `setAppMode` 在切换时把 `cursorPosition` 覆写为活跃 facade 的真实行列；
  `MilkdownEditor` 的 `onSelectionChange` 回调经 `facade.getSelection()?.from` 换算行列。

- [ ] **Step 1: 加结构断言**

`tests/mode-boundary.test.mjs` 末尾追加：
```js
// ── 编辑/代码模式互切：切换瞬间从活跃 facade 捕获真实光标行 ──
assert.match(store, /lineColFromSource/, 'setAppMode 必须用 lineColFromSource 换算行列')
assert.match(store, /getEditorFacade\(\)\?\.getSelection\(\)/, 'setAppMode 必须读活跃 facade 选区')
assert.match(milkdown, /onSelectionChange\(\(sel\) => \{[\s\S]*?facade\.getSelection\(\)/, 'Milkdown 光标跟踪必须用源码偏移换算行列')
assert.match(milkdown, /cursor\?\.line > 1/, '恢复只对非首行生效，避免首行切换跳动')
```
（需在文件顶部补 `const milkdown = read('src/components/editor/MilkdownEditor.tsx')`。）

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/mode-boundary.test.mjs`
Expected: FAIL（当前 setAppMode 无 getSelection 捕获、Milkdown 直接 `sel.from`）。

- [ ] **Step 3: 实现 setAppMode 捕获**

`src/store/editorStore.ts`：`import { lineColFromSource } from '../utils/textStats'`。
`setAppMode` 的 `if (appMode !== get().appMode)` 块内，在 `updateDoc` 之后：
```ts
const facade = getEditorFacade()
const sel = facade?.getSelection()
if (sel && current !== undefined) {
  const { line, column } = lineColFromSource(current, sel.from)
  set({ cursorPosition: { line, column } })
}
```

- [ ] **Step 4: 实现 Milkdown 光标跟踪 + 恢复焦点**

`MilkdownEditor.tsx` :91-95 的 `onSelectionChange` 回调改为用源码偏移：
```ts
const srcSel = facade.getSelection() ?? sel
const { line, column } = lineColFromSource(facade.getText(), srcSel.from)
useEditorStore.getState().setCursorPosition({ line, column })
```
:84-88 的恢复块在 `facade.setSelection(off, off)` 后补 `facade.focus()`。

- [ ] **Step 5: 跑测试确认通过**

Run: `node --import tsx --test tests/mode-boundary.test.mjs`
Expected: PASS。

- [ ] **Step 6: 全量门禁 + 提交**

Run: `npm run typecheck && npm test`
Expected: PASS。

```bash
git add src/store/editorStore.ts src/components/editor/MilkdownEditor.tsx tests/mode-boundary.test.mjs
git commit -m "fix(editor): 编辑/代码模式切换保持章节焦点一致 (#36)"
```

---

### Task 4: 阅读模式仿真翻书（#37）

**Files:**
- Modify: `src/styles/read-mode.css`（:400-437 翻页动画重做 + `.read-page` 加 `position: relative`）
- Test: `tests/read-mode-outline.test.mjs`

**Interfaces:**
- Consumes: 无（仅 CSS keyframes/类，JSX 不变）
- Produces: `.read-spread--leaving.r-dir-1 .read-page--right` 绕左脊 `rotateY(-90deg)`、
  `.r-dir-neg1 .read-page--left` 绕右脊 `rotateY(90deg)`、两者 `backface-visibility: hidden` 且带
  `::after` 纸边阴影；`.read-spread--enter` 改为静置淡入；留守页/书脊 120ms 淡出。

- [ ] **Step 1: 加结构断言**

`tests/read-mode-outline.test.mjs` 末尾追加：
```js
const css = readFileSync(new URL('../src/styles/read-mode.css', import.meta.url), 'utf8')
assert.match(css, /backface-visibility:\s*hidden/, '翻动页必须 backface-hidden')
assert.match(css, /read-turn-out-left/, '必须定义绕书脊转出的 keyframes（沿用 read-turn 前缀，onFlipEnd 靠它摘除）')
assert.match(css, /read-spread--leaving\.r-dir-1 \.read-page--right::after/, '翻动右页必须有纸边阴影')
assert.match(css, /read-spread-reveal/, '进入页必须静置淡入')
assert.match(css, /prefers-reduced-motion[\s\S]*animation:\s*none\s*!important/, 'reduced-motion 必须跳过动画')
assert.match(mode, /animationName\.startsWith\('read-turn'\)/, 'onFlipEnd 必须按 read-turn 前缀摘除 leaving（连点翻页不重复）')
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/read-mode-outline.test.mjs`
Expected: FAIL（当前无 backface-hidden / turn-out keyframes / ::after）。

- [ ] **Step 3: 实现动画**

`read-mode.css`：替换 :400-437 的翻页动画块为「仿真翻书」版本（见设计 §37）：
- `.read-page` 加 `position: relative`。
- `.read-spread--enter` → `z-index:1` + `animation: read-spread-reveal var(--t-slow) ease-out both`；
  `.read-spread--leaving` → `z-index:2`。
- `.r-dir-1 .read-page--right` / `.r-dir-neg1 .read-page--left` → 复用**既有 keyframe 名**
  `read-turn-out-left` / `read-turn-out-right`（`onFlipEnd` 按 `read-turn` 前缀摘除 leaving，名字不能改），
  改写其 `to` 为 `rotateY(∓90deg)`，`transform-origin` 书脊侧，`backface-visibility: hidden`，
  `::after` 纸边阴影渐变。
- 留守页/书脊 → `read-fade-out 120ms ease-out both`。
- 删 `read-spread-in-right/left` 旧进入 keyframes；新增 `read-spread-reveal`、`read-page-shadow`。
- 保留 `prefers-reduced-motion` 媒体块（动画 none）。

- [ ] **Step 4: 跑测试确认通过**

Run: `node --import tsx --test tests/read-mode-outline.test.mjs`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/styles/read-mode.css tests/read-mode-outline.test.mjs
git commit -m "feat(read): 仿真翻书——绕书脊翻转+纸边阴影，进入页静置揭示 (#37)"
```

---

### Task 5: 阅读模式工具栏重排（#38）

**Files:**
- Modify: `src/components/editor/ReadMode.tsx`（去 label；控件左移；去目录按钮；footer 移入工具栏；删页码/进度）
- Modify: `src/styles/globals.css`（`.read-mode-toolbar`/`.read-mode-controls`/`.read-mode-exit-btn`）
- Modify: `src/styles/read-mode.css`（`.read-book-footer` 改为工具栏内布局；删 `.read-page-indicator`/`.read-progress-*`）
- Test: `tests/pages-buttons.test.mjs`、`tests/read-mode-outline.test.mjs`
- Test: `tests/e2e/full-feature-audit.mjs`（e2e 一致性，不本地运行）

**Interfaces:**
- Consumes: 既有 `go/spread/maxSpread/setReadLayout/setReadFontSize/setAppMode`。
- Produces: `.read-mode-toolbar` 为 `grid-template-columns: 1fr auto 1fr`；
  `.read-mode-controls` 左对齐；`.read-book-footer`（仅「上一页/下一页」+ `.read-footer-sep` 小圆点）居中；
  `.read-mode-exit-btn` `justify-self: end`。`read-mode-label` 与「目录」按钮、`.read-page-indicator` 移除。

- [ ] **Step 1: 更新结构测试**

`tests/pages-buttons.test.mjs`：
- :16 的 `['上一页','下一页','放大字体','缩小字体','目录','布局宽度']` 去掉 `'目录'`。
- :18 的接线列表去掉 `setShowOutline`，改加 `read-book-footer`、`read-footer-sep`。
- :29 的 SettingsDialog 断言已含「自定义颜色」，无需改。

`tests/read-mode-outline.test.mjs`：
- :10 `assert.match(mode, /setShowOutline\(!showOutline\)/, ...)` 改为
  `assert.doesNotMatch(mode, /setShowOutline/, 'ReadMode 不再直接切换大纲（走主界面大纲按钮）')`。
- 追加 `assert.doesNotMatch(mode, /read-mode-label/, '阅读模式不显示文档标题')`、
  `assert.doesNotMatch(mode, /read-page-indicator|read-progress/, '底栏页码/进度点移除')`。

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/pages-buttons.test.mjs tests/read-mode-outline.test.mjs`
Expected: FAIL（当前 ReadMode 仍含目录/setShowOutline/read-mode-label）。

- [ ] **Step 3: 实现 ReadMode.tsx**

重排工具栏 JSX：删 `<span className="read-mode-label">`；`read-mode-controls` 保留
「布局宽度/缩小/字号值/放大」4 个元素，删「目录」按钮；把「上一页/下一页 + `read-footer-sep`」
两个按钮从 `.read-book` 底部移到工具栏中央的 `.read-book-footer`；删 `.read-book` 底部的
页码指示与进度点/进度条块（:362-384）；删 `const DOT_LIMIT = 12`（:28，进度点/条移除后为
未用局部量，`noUnusedLocals` 会报错）。

- [ ] **Step 4: 实现 CSS**

`globals.css`：`.read-mode-toolbar` 改 `display:grid; grid-template-columns:1fr auto 1fr; align-items:center;`
（保留 gap/padding/背景）；`.read-mode-controls` 去 `flex:1; justify-content:center` 改
`justify-content:flex-start`；`.read-mode-exit-btn` 加 `justify-self:end`。
`read-mode.css`：`.read-book-footer` 改 `display:flex; align-items:center; justify-content:center; gap:10px; padding:0;`；
新增 `.read-footer-sep`（6px 圆点，`background: var(--border-default)`）；删
`.read-page-indicator`/`.read-progress-dots`/`.read-progress-dot`/`.read-progress-bar`/`.read-progress-fill`。

- [ ] **Step 5: 跑测试确认通过**

Run: `node --import tsx --test tests/pages-buttons.test.mjs tests/read-mode-outline.test.mjs`
Expected: PASS。

- [ ] **Step 6: 同步 e2e 一致性（不本地运行）**

`tests/e2e/full-feature-audit.mjs`：:568-571 的 `.read-page-indicator` 断言改为
`.read-book-footer` 内「上一页/下一页」按钮存在断言（或删除该页数断言）。

- [ ] **Step 7: 全量门禁 + 提交**

Run: `npm run typecheck && npm test`
Expected: PASS。

```bash
git add src/components/editor/ReadMode.tsx src/styles/globals.css src/styles/read-mode.css tests/pages-buttons.test.mjs tests/read-mode-outline.test.mjs tests/e2e/full-feature-audit.mjs
git commit -m "feat(read): 工具栏重排——去标题/目录，控件左移，翻页钮居中 (#38)"
```

---

### Task 6: 历史面板背景随内容主题（#39）

**Files:**
- Modify: `src/components/panels/HistoryPanel.tsx`（`.history-scroll-area` 加 data-content-theme/data-theme）
- Modify: `src/styles/content-theme-sync.css`（表面色重定向选择器加 `.history-scroll-area[data-content-theme]`）
- Test: `tests/content-theme.test.mjs`

**Interfaces:**
- Consumes: `useSettingsStore`（`contentTheme`）、`resolveTheme`（hooks/useTheme）。
- Produces: `.history-scroll-area[data-content-theme]` 用 `--doc-bg` 背景并重映射 `--text-*/--border-*`，
  随内容主题与亮/暗切换。

- [ ] **Step 1: 加结构断言**

`tests/content-theme.test.mjs` 末尾追加：
```js
const history = read('src/components/panels/HistoryPanel.tsx')
assert.match(history, /data-content-theme/, '历史面板预览容器必须写 data-content-theme')
assert.match(history, /data-theme=\{resolveTheme\(appTheme\)/, '历史容器 data-theme 必须归一化')
assert.match(themesCss, /\.history-scroll-area\[data-content-theme\]/, '内容主题 CSS 必须覆盖 .history-scroll-area')
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: FAIL（HistoryPanel 无 data-content-theme；CSS 未覆盖）。

- [ ] **Step 3: 实现**

`HistoryPanel.tsx`：引入 `useSettingsStore` 与 `resolveTheme`，读 `contentTheme`/`appTheme`，
给 `.history-scroll-area` 加 `data-content-theme={contentTheme}` 与
`data-theme={resolveTheme(appTheme) === 'dark' ? 'dark' : 'light'}`。
`content-theme-sync.css`：把「表面色重定向」块（:115-135）的选择器
`.preview-doc[data-content-theme], .read-article-body[data-content-theme]` 追加
`, .history-scroll-area[data-content-theme]`。

- [ ] **Step 4: 跑测试确认通过**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: PASS。

- [ ] **Step 5: 全量门禁 + 提交**

Run: `npm run typecheck && npm test`
Expected: PASS。

```bash
git add src/components/panels/HistoryPanel.tsx src/styles/content-theme-sync.css tests/content-theme.test.mjs
git commit -m "feat(history): 预览背景随内容主题色变化 (#39)"
```

# 内容主题对齐 lzeditor 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 Milkdown 编辑区的 md 内容显示与 lzeditor 一致——新增内容主题（paper/slate/forest）选择器并同步到编辑区/预览/阅读模式，逐块核验渲染保真。

**Architecture:** 在既有 settingsStore 增加 `contentTheme` 设置作为唯一内容显示主题来源；`MilkdownEditor`/`SidebarPreview`/`ReadMode` 三处内容容器统一读它并设置 `data-content-theme`；在 vendored `content-themes.css` 基础上扩展选择器与表面色重定向，使三处共用同一 `--doc-*` 调色板。其余功能（工具栏/面板/AI/源码模式/渲染管线）不动。

**Tech Stack:** React 19 + TypeScript + Zustand + Milkdown/ProseMirror + 既有 `node --test` 源码断言测试。

**Spec:** `docs/superpowers/specs/2026-11-30-content-display-design.md`（设计文档；本计划自 spec 论证）。

## Global Constraints

- 内容主题合法值：`'paper' | 'slate' | 'forest'`，默认 `'paper'`（与编辑区当前硬编码一致）。
- 调色板值以 `src/additional/milkdown/lzeditor/theme/content-themes.css` 为准，不得另造新色值。
- 不改 `mdToHtml` 渲染管线、不改 `typographyTheme`（排版主题）语义；内容主题只叠加调色板层。
- 不回退 vendored CSS 成参照版；保持 `.lzeditor-editor-shell` 作用域适配。
- 测试用项目既有源码断言风格（`tests/*.test.mjs`，`node --import tsx --test`），门禁 `npm run check`（typecheck + test）必须全绿。
- 每次提交只含本任务文件，遵守项目既有 commit 风格（`feat:`/`fix:`/`test:`/`docs:`）。

## Review Focus

- 内容主题在**亮/暗**两种 app 外观下都正确激活 `--doc-*`（paper/slate/forest × light/dark）。
- 编辑器与预览/阅读模式的**同一内容主题**调色板一致（无纸面/石板/森林混色）。
- 预览/阅读模式在加了 `data-content-theme` 后**不破坏**既有 `typographyTheme` 的字体/间距语义。
- 源码模式（CodeMirror）与外观主题（parchment/dark）、强调色**不受影响**。

---

### Task 1: `contentTheme` 设置项

**Files:**
- Modify: `src/shared/types.ts:150`（`SettingsState` 加字段）
- Modify: `src/store/settingsStore.ts:38`（`DEFAULT_SETTINGS` 加默认值）
- Test: `tests/content-theme.test.mjs`（新建）

**Interfaces:**
- Consumes: 无。
- Produces: `SettingsState.contentTheme?: 'paper' | 'slate' | 'forest'`；`DEFAULT_SETTINGS.contentTheme: 'paper'`。后续任务读 `useSettingsStore(s => s.contentTheme)`。

- [ ] **Step 1: Write the failing test**

```javascript
// tests/content-theme.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const types = read('src/shared/types.ts')
const store = read('src/store/settingsStore.ts')
assert.match(types, /contentTheme\??:\s*'paper'\s*\|\s*'slate'\s*\|\s*'forest'/, 'SettingsState 必须有 contentTheme 字段')
assert.match(store, /contentTheme:\s*'paper'/, 'DEFAULT_SETTINGS 必须默认 paper')
console.log('content theme setting ok')
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: FAIL（断言不匹配）

- [ ] **Step 3: 在 `src/shared/types.ts` 的 `SettingsState` 加 `contentTheme?: 'paper' | 'slate' | 'forest'`（放在 `editorFont?` 附近的 Editor layout 分组）**

放在 `lineHeight?` 之后、`contentWidth?` 之前，与其它编辑排版设置同组。

- [ ] **Step 4: 在 `src/store/settingsStore.ts` 的 `DEFAULT_SETTINGS` 加 `contentTheme: 'paper'`（放在 `contentWidth` 之后的 Editor layout 分组）**

持久化走既有订阅（`lzeditor-settings` 全量落盘），无需迁移。

- [ ] **Step 5: Run test to verify it passes**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/shared/types.ts src/store/settingsStore.ts tests/content-theme.test.mjs
git commit -m "feat: 新增内容主题设置项（paper/slate/forest，默认 paper）"
```

---

### Task 2: 「内容主题」区块

**Files:**
- Modify: `src/components/panels/SettingsDialog.tsx`（`ThemeSettingsView`，在「外观主题」区块后加「内容主题」区块；新增 `CONTENT_THEME_OPTIONS`）
- Test: `tests/content-theme.test.mjs`（扩展）

**Interfaces:**
- Consumes: `useSettingsStore` 的 `contentTheme`/`updateSetting`（`u`）。
- Produces: 「内容主题」区块渲染 3 张卡片（paper/slate/forest），点选调 `u('contentTheme', id)`。

- [ ] **Step 1: 扩展测试——断言对话框含「内容主题」区块与三种主题**

```javascript
// 追加到 tests/content-theme.test.mjs
const dialog = read('src/components/panels/SettingsDialog.tsx')
assert.match(dialog, /内容主题/, '设置页必须有「内容主题」区块')
for (const id of ['paper', 'slate', 'forest']) {
  assert.match(dialog, new RegExp(`id:\\s*'${id}'`), `内容主题必须有 ${id}`)
}
assert.match(dialog, /u\('contentTheme',\s*t\.id\)/, '内容主题卡片点选必须写 contentTheme')
```

- [ ] **Step 2: Run to verify fail**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: FAIL

- [ ] **Step 3: 在 `SettingsDialog.tsx` 加 `CONTENT_THEME_OPTIONS`（paper/slate/forest，各含 name/desc/预览色），并在 `ThemeSettingsView` 的「外观主题」区块后加「内容主题」区块**

复用既有 `theme-preview-card`/`theme-preview-thumb`/`theme-preview-info` 结构与 `settings-section` 样式；预览色取自 content-themes.css 对应 `--doc-bg`（paper `#faf6ee`、slate `#f7f8fa`、forest `#f5f7f2`）。点选 `u('contentTheme', t.id)` 即时生效。

- [ ] **Step 4: Run to verify pass**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/panels/SettingsDialog.tsx tests/content-theme.test.mjs
git commit -m "feat: 主题设置页新增「内容主题」区块（paper/slate/forest）"
```

---

### Task 3: 编辑区 shell 读内容主题

**Files:**
- Modify: `src/components/editor/MilkdownEditor.tsx:265`（shell 的 `data-content-theme` 由硬编码 `"paper"` 改为读设置）
- Test: `tests/content-theme.test.mjs`（扩展）

**Interfaces:**
- Consumes: `useSettingsStore(s => s.contentTheme)`。
- Produces: 编辑区 shell 的 `data-content-theme` 随设置变化，触发 `--doc-*` token。

- [ ] **Step 1: 扩展测试——断言 MilkdownEditor 读 contentTheme 且不再硬编码 paper**

```javascript
// 追加
const editor = read('src/components/editor/MilkdownEditor.tsx')
assert.match(editor, /contentTheme/, 'MilkdownEditor 必须读 contentTheme')
assert.doesNotMatch(editor, /data-content-theme="paper"/, '编辑区不得硬编码 paper')
assert.match(editor, /data-content-theme=\{contentTheme\}/, 'shell 必须用 contentTheme 变量')
```

- [ ] **Step 2: Run to verify fail**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: FAIL

- [ ] **Step 3: 在 `MilkdownEditor.tsx` 读 `contentTheme`，把 shell 的 `data-content-theme="paper"` 改为 `data-content-theme={contentTheme}`**

保留既有的 `data-theme` 镜像 effect 与 `--doc-bg` 钉死逻辑。

- [ ] **Step 4: Run to verify pass**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/editor/MilkdownEditor.tsx tests/content-theme.test.mjs
git commit -m "feat: 编辑区 shell 内容主题改为读设置"
```

---

### Task 4: 内容主题同步到预览与阅读模式

**Files:**
- Modify: `src/components/sidebar/SidebarPreview.tsx:148`（`.preview-doc` 加 `data-content-theme`/`data-theme`）
- Modify: `src/components/editor/ReadMode.tsx:291,295`（`.read-article-body` 加 `data-content-theme`/`data-theme`）
- Modify: `src/additional/milkdown/lzeditor/theme/content-themes.css`（扩展选择器含 `.preview-doc[data-content-theme]` 与 `.read-article-body[data-content-theme]`，并加表面色重定向）
- Test: `tests/content-theme.test.mjs`（扩展）

**Interfaces:**
- Consumes: `useSettingsStore(s => s.contentTheme)`、`resolveTheme(appTheme)`（亮/暗）。
- Produces: 预览/阅读内容容器与编辑区共用同一 `--doc-*` 调色板；表面色（背景/文字/标题/边框/代码背景）随内容主题。

- [ ] **Step 1: 扩展测试——断言预览/阅读容器写 data-content-theme 且内容主题 CSS 覆盖这些容器**

```javascript
// 追加
const preview = read('src/components/sidebar/SidebarPreview.tsx')
const readMode = read('src/components/editor/ReadMode.tsx')
const themesCss = read('src/additional/milkdown/lzeditor/theme/content-themes.css')
assert.match(preview, /data-content-theme/, '预览容器必须写 data-content-theme')
assert.match(readMode, /data-content-theme/, '阅读容器必须写 data-content-theme')
for (const sel of ['.preview-doc[data-content-theme="paper"]', '.read-article-body[data-content-theme="paper"]']) {
  assert.match(themesCss, new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `内容主题 CSS 必须覆盖 ${sel}`)
}
```

- [ ] **Step 2: Run to verify fail**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: FAIL

- [ ] **Step 3a: `SidebarPreview.tsx` 读 `contentTheme`，给 `.preview-doc` 设 `data-content-theme={contentTheme}` 与 `data-theme`（镜像 app 亮/暗，仿 MilkdownEditor 的 MutationObserver 路径）**

`data-theme` 取 `resolveTheme(appTheme)`（`appTheme = useSettingsStore(s => s.theme)`），随 app 主题变化同步。

- [ ] **Step 3b: `ReadMode.tsx` 同样给两处 `.read-article-body` 设 `data-content-theme`/`data-theme`**

`appTheme` 已存在；在 `renderSpread` 里把 `data-content-theme`/`data-theme` 写到 `.read-article-body`（或包一层），保证翻页重建后仍在。

- [ ] **Step 3c: 在 `content-themes.css` 把每个 `[data-content-theme]` 选择器扩展为同时匹配 `.preview-doc[data-content-theme]` 与 `.read-article-body[data-content-theme]`（含 dark 分支），并新增表面色重定向规则**

重定向规则（放在文件末尾，作用域限定这两个容器）：
```css
.preview-doc[data-content-theme], .read-article-body[data-content-theme] {
  background: var(--doc-bg);
  color: var(--doc-text);
}
.preview-doc[data-content-theme] h1, .preview-doc[data-content-theme] h2,
.preview-doc[data-content-theme] h3, .preview-doc[data-content-theme] strong,
.read-article-body[data-content-theme] h1, .read-article-body[data-content-theme] h2,
.read-article-body[data-content-theme] h3, .read-article-body[data-content-theme] strong {
  color: var(--doc-text);
}
.preview-doc[data-content-theme] a, .read-article-body[data-content-theme] a {
  color: var(--doc-accent);
}
.preview-doc[data-content-theme] pre, .read-article-body[data-content-theme] pre {
  background: var(--doc-code-bg);
}
```
（具体选择器/属性以实测定；不破坏 `typographyTheme` 的字体与间距。）

- [ ] **Step 4: Run to verify pass**

Run: `node --import tsx --test tests/content-theme.test.mjs`
Expected: PASS

- [ ] **Step 5: 跑全部门禁**

Run: `npm run check`
Expected: typecheck 0 错误，test 全绿

- [ ] **Step 6: Commit**

```bash
git add src/components/sidebar/SidebarPreview.tsx src/components/editor/ReadMode.tsx src/additional/milkdown/lzeditor/theme/content-themes.css tests/content-theme.test.mjs
git commit -m "feat: 内容主题同步到预览与阅读模式"
```

---

### Task 5: 内容渲染保真核验与修正

**Files:**
- Modify: 视核验结果而定（`src/additional/milkdown/lzeditor/editor/editor-extensions.ts`、相关 CSS 或插件文件）
- Test: 无（人工核验清单）

**Interfaces:**
- Consumes: Task 1–4 的 `contentTheme` 接线。
- Produces: 无新接口；确认编辑区各块类型渲染与 lzeditor 一致。

- [ ] **Step 1: 构造覆盖全部块类型的样例文档（临时或测试文档）**

包含：标题 1–6、有序/无序/任务列表、引用、分隔线、行内粗/斜/删除线/上标/下标/行内码、表格、围栏代码块（含语言标签）、图片、链接、行内公式/块级公式、Mermaid、GitHub 告警框（> [!NOTE] 等）、TOC、脚注、wiki 链接、frontmatter、HTML 标签、分隔线。

- [ ] **Step 2: 运行 dev server，在 Milkdown 编辑区渲染样例，逐块与 lzeditor 参照对照**

Run: `npm run dev:web`（或既有 dev 流程），打开样例文档。
对照：`/tmp/opencode/lzeditor`（v1.4.9-rc.2）同文档渲染。
Expected: 每块类型视觉/行为一致；不一致处记录。

- [ ] **Step 3: 修正发现的偏差**

仅修影响**内容显示**的偏差（块渲染、行内标记、CSS）；不改编辑交互层。每处修正提交一次。

- [ ] **Step 4: 回归门禁**

Run: `npm run check`
Expected: typecheck 0，test 全绿

- [ ] **Step 5: Commit（若 Step 3 有改动）**

```bash
git add -A src/additional/milkdown/lzeditor tests
git commit -m "fix: 内容渲染保真对齐 lzeditor"
```

---

## Self-Review

- **Spec 覆盖**：目标 1→Task 1；目标 2→Task 2；目标 3→Task 3；目标 4→Task 4；目标 5→Task 4（dark/light 由 `data-theme` 镜像覆盖）；目标 6→Task 5。非目标（编辑交互层/AI）与反目标（渲染管线/排版主题/源码模式）在 Global Constraints 与 Review Focus 明示。无缺口。
- **步骤粒度**：每步单一可检查动作；测试步骤含确切断言，实现步骤含确切签名/值，验证步骤含确切命令与预期。无「TBD」行。
- **类型一致**：`contentTheme: 'paper' | 'slate' | 'forest'` 在 Task 1 定义，Task 2–4 消费同一字段名；`data-content-theme` 属性名贯穿一致。
- **Review Focus**：亮/暗 × 三主题（Task 4 的 `data-theme` 镜像 + 扩展选择器）；编辑器/预览/阅读一致（Task 4 共用 `--doc-*`）；不破坏 `typographyTheme`（Global Constraints + Task 4 重定向仅表面色）；源码模式/外观主题不受影响（Task 1–4 不触碰 CM6 与外观主题文件）。
- **比例**：计划长度与设计文档规模相称；代码块仅含测试断言与签名，未转录实现体。

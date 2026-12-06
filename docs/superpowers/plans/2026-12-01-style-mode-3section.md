# 样式模式 3 段式重构 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把样式模式重构为 3 段式（左竖向主题卡栏 | 中阅读区含真机预览 | 右公众号主题浮层），并让主题侧边栏的 token 类控件实时换肤。

**Architecture:** 复用 ACKS 引擎，通过派生主题对象注入覆盖：`renderAcksArticle(host, md, themeId, overrides?)` 合并 `{...base, ...overrides}` 后调用引擎全局 `MD.stabilizeTheme` 再稳定对比度（引擎源码零改动）。新增 `styleModeStore`（zustand）承载平台/缩放/侧边栏开合/覆盖/卡栏可见。右侧主题面板为固定浮层（复用 AI 面板定位），真机预览头部常驻居中，适配缩放用**宽度重排**（非 transform）以保证章节滚动精确。

**Tech Stack:** React 19 + TypeScript + Vite，zustand，Node 内置 test runner（`node --import tsx --test tests/*.test.mjs`），happy-dom。

**Spec:** `docs/superpowers/specs/2026-11-30-style-mode-3section-design.md`

## Global Constraints

- ACKS 引擎源码（`src/vendor/acks/engine/`）**零改动**。
- `acks-mapping.ts` 的 `AcksTheme`/`acksThemeToLzTokens`/`acksThemeToLzCss`/`acksThemeCardMeta`/`DEFAULT_TYPOGRAPHY_THEME` **不改**。
- 复制/导出路径（`copyRichText`、`ExportDialog`）**不改**，保持基础预设主题。
- 新增覆盖类型 `AcksThemeOverrides`（枚举域为字面量联合，非法值在类型层即拦截）。
- 适配缩放一律**宽度重排**（渲染宽度 = 平台逻辑宽 × 适配比例），禁止对滚动容器用 `transform: scale`。
- 样式模式宿主（`.app-right-panel--style`）独占全宽已由 `layout.css:1780` 保证，本计划不改全局布局。

## Review Focus

- **深底色/深荧光笔覆盖后文字仍可读** — 预期：切底色到深色或随机后正文与背景对比度足够。测试：Task 2（eval 引擎验证 `MD.stabilizeTheme` 修正深底深字）+ Task 3（store 覆盖与 reset 语义）。
- **适配缩放不破坏章节/大纲滚动** — 预期：缩放到 73% 后 `useScrollSpy`/`scrollTo` 仍精确（无 transform）。测试：Task 1（`deviceWidthFor` 返回重排宽）+ Task 4（源断言 `DeviceFrame` 无 `transform: scale`）。
- **切换预设主题清空覆盖** — 预期：点选卡栏/下拉某预设主题后回到纯预设。测试：Task 6（源断言 `pickStyle` 调 `resetOverrides`）。
- **随机不产出越界枚举** — 预期：`randomOverrides` 只返回合法枚举域。测试：Task 1（逐键校验域）。
- **复制/导出保持基础主题** — 预期：公众号复制仍走 `copyRichText(renderedHtml)`（基础），不内联主题。测试：Task 6（源断言复制路径未改）。

---

### Task 1: 纯逻辑模块（设备宽度 + 覆盖域/选项/随机）

**Files:**
- Create: `src/utils/devicePreview.ts`
- Create: `src/styles/acks-overrides.ts`
- Test: `tests/device-preview.test.mjs`, `tests/acks-overrides.test.mjs`

**Interfaces:**
- Produces:
  - `type DevicePlatform = 'iphone' | 'android' | 'ipad'`
  - `const DEVICE_LOGICAL_WIDTH: Record<DevicePlatform, number>`（iphone 375 / android 360 / ipad 768）
  - `const DEFAULT_FIT_SCALE = 0.73`
  - `function deviceWidthFor(platform: DevicePlatform, fitScale: number): number`（`Math.round(宽 × fitScale)`）
  - `type QuoteStyle = 'leftbar' | 'card' | 'box' | 'plain'`
  - `type H1Style = 'center' | 'left'`
  - `type HeadingMark = 'bar' | 'plain' | 'underline'`
  - `type DividerStyle = 'dashed' | 'solid' | 'ornament' | 'dots' | 'wave'`
  - `interface AcksThemeOverrides { accent?; bg?; emphasis?; markBg?; quoteStyle?; h1Style?; headingMark?; dividerStyle?; codeBlockBg?; codeBlockText?; radius? }`
  - `const QUOTE_STYLE_OPTIONS: Array<{ id: QuoteStyle; label: string }>`（色条引用→leftbar、淡底引言→card、便签虚线→box、细描边→plain）
  - `const HEADING_STYLE_OPTIONS: Array<{ id: string; label: string; h1Style?: H1Style; headingMark?: HeadingMark }>`（12 项，含 h1Style/headingMark 合法组合；不支持的截图项映射到最接近的合法组合）
  - `const EMPHASIS_OPTIONS: Array<{ id: 'body'|'accent'; label: string }>`（正文色/强调色）
  - `const HIGHLIGHT_OPTIONS: Array<{ id: string; label: string; markBg: string }>`（不启用/柠檬黄/薄荷绿/蜜桃粉/天空蓝）
  - `const DIVIDER_STYLE_OPTIONS: Array<{ id: DividerStyle; label: string }>`（细实线→solid、虚线→dashed、花纹→ornament）
  - `const CODE_BLOCK_OPTIONS: Array<{ id: 'light'|'dark'; codeBlockBg: string; codeBlockText: string }>`
  - `const RADIUS_OPTIONS: number[]`（`[0,2,4,6,8,12,16]`）
  - `const THEME_COLOR_PALETTE: string[]`（14 色）
  - `const BG_MODE_OPTIONS: Array<{ id: 'light'|'paper'|'dark'; bg: string }>`
  - `function randomOverrides(): AcksThemeOverrides`

- [ ] **Step 1: Write the failing tests**

`tests/device-preview.test.mjs`:
```js
import assert from 'node:assert/strict'
import { deviceWidthFor, DEVICE_LOGICAL_WIDTH, DEFAULT_FIT_SCALE, DevicePlatform } from '../src/utils/devicePreview.ts'
assert.equal(deviceWidthFor('iphone', 0.73), 274)            // Math.round(375*0.73)
assert.equal(deviceWidthFor('ipad', 0.73), 561)              // Math.round(768*0.73)
assert.equal(deviceWidthFor('iphone', 1), 375)
assert.equal(DEVICE_LOGICAL_WIDTH.iphone, 375)
assert.equal(DEFAULT_FIT_SCALE, 0.73)
```

`tests/acks-overrides.test.mjs`:
```js
import assert from 'node:assert/strict'
import {
  AcksThemeOverrides, QUOTE_STYLE_OPTIONS, HEADING_STYLE_OPTIONS, EMPHASIS_OPTIONS,
  HIGHLIGHT_OPTIONS, DIVIDER_STYLE_OPTIONS, CODE_BLOCK_OPTIONS, RADIUS_OPTIONS,
  THEME_COLOR_PALETTE, BG_MODE_OPTIONS, randomOverrides,
  QuoteStyle, H1Style, HeadingMark, DividerStyle,
} from '../src/styles/acks-overrides.ts'
const QUOTE = new Set(['leftbar','card','box','plain'])
const H1 = new Set(['center','left'])
const HM = new Set(['bar','plain','underline'])
const DIV = new Set(['dashed','solid','ornament','dots','wave'])
// 选项域全部合法
for (const o of QUOTE_STYLE_OPTIONS) assert.ok(QUOTE.has(o.id), `quote ${o.id}`)
for (const o of HEADING_STYLE_OPTIONS) { if (o.h1Style) assert.ok(H1.has(o.h1Style)); if (o.headingMark) assert.ok(HM.has(o.headingMark)) }
for (const o of DIVIDER_STYLE_OPTIONS) assert.ok(DIV.has(o.id), `divider ${o.id}`)
assert.deepEqual(RADIUS_OPTIONS, [0,2,4,6,8,12,16])
assert.equal(THEME_COLOR_PALETTE.length, 14)
assert.equal(BG_MODE_OPTIONS.map(x=>x.id).sort().join(','), 'dark,light,paper')
// 随机只产合法域
for (let i=0;i<200;i++) {
  const r = randomOverrides()
  if (r.quoteStyle) assert.ok(QUOTE.has(r.quoteStyle))
  if (r.h1Style) assert.ok(H1.has(r.h1Style))
  if (r.headingMark) assert.ok(HM.has(r.headingMark))
  if (r.dividerStyle) assert.ok(DIV.has(r.dividerStyle))
  if (r.radius != null) assert.ok(RADIUS_OPTIONS.includes(r.radius))
  if (r.accent) assert.ok(/^#[0-9a-fA-F]{6}$/.test(r.accent))
  if (r.bg) assert.ok(/^#[0-9a-fA-F]{6}$/.test(r.bg))
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --import tsx --test tests/device-preview.test.mjs tests/acks-overrides.test.mjs`
Expected: FAIL（模块不存在，`ERR_MODULE_NOT_FOUND`）

- [ ] **Step 3: Implement `src/utils/devicePreview.ts` 与 `src/styles/acks-overrides.ts`**

`devicePreview.ts` 按 Interfaces 直出。`acks-overrides.ts` 的 `randomOverrides` 从 `THEME_COLOR_PALETTE` 随机取 `accent`、从 `BG_MODE_OPTIONS` 随机取 `bg`、按需随机取 `quoteStyle/h1Style/headingMark/dividerStyle/radius`，全部取自对应合法域。

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --import tsx --test tests/device-preview.test.mjs tests/acks-overrides.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/utils/devicePreview.ts src/styles/acks-overrides.ts tests/device-preview.test.mjs tests/acks-overrides.test.mjs
git commit -m "feat(style): device-preview 宽度与 ACKS 覆盖域纯逻辑模块"
```

---

### Task 2: `renderAcksArticle` 支持覆盖 + 对比度再稳定

**Files:**
- Modify: `src/styles/acks-themes.ts`（`renderAcksArticle` 第 4 参 + 合并 + stabilize）
- Test: `tests/acks-override-wiring.test.mjs`, `tests/acks-stabilize.test.mjs`

**Interfaces:**
- Consumes: `AcksThemeOverrides`（Task 1）
- Produces: `renderAcksArticle(host: HTMLElement, mdHtml: string, themeId: string, overrides?: AcksThemeOverrides): void`（向后兼容，可选第 4 参）

- [ ] **Step 1: Write the failing tests**

`tests/acks-override-wiring.test.mjs`（源断言）:
```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const src = readFileSync(new URL('../src/styles/acks-themes.ts', import.meta.url), 'utf8')
assert.match(src, /overrides\?: AcksThemeOverrides/, 'renderAcksArticle 需可选 AcksThemeOverrides 第 4 参')
assert.match(src, /import.*AcksThemeOverrides/, '需 import AcksThemeOverrides')
assert.match(src, /stabilizeTheme/, '合并后需调用 MD.stabilizeTheme 再稳定对比度')
assert.match(src, /\{ \.\.\.t, \.\.\.overrides \}|\.\.\.overrides/, '需以覆盖合并进主题对象')
```

`tests/acks-stabilize.test.mjs`（行为：深底再稳定）:
```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL(`../src/vendor/acks/engine/${p}`, import.meta.url), 'utf8')
eval(read('theme-core.js')); eval(read('theme-revision.js'))
const MD = globalThis.MD
// 浅色主题改成深色底后，文字被重新校正为可读（对比度 >= 4.5）
const base = MD.THEMES['graphite']
const merged = MD.stabilizeTheme({ ...base, bg: '#0d1117' })
assert.ok(MD.contrast(merged.text, merged.bg) >= 4.5, `深底文字对比度 ${MD.contrast(merged.text, merged.bg)}`)
// 荧光笔深底：markText 相对 markBg 可读
const m2 = MD.stabilizeTheme({ ...base, markBg: '#1a1a1a' })
assert.ok(MD.contrast(m2.markText, m2.markBg) >= 3)
// stabilize 不改共享基主题（副本语义）
assert.ok(MD.contrast(base.text, base.bg) >= 4.5)
assert.notEqual(base.bg, '#0d1117')
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --import tsx --test tests/acks-override-wiring.test.mjs tests/acks-stabilize.test.mjs`
Expected: FAIL（`AcksThemeOverrides`/`stabilizeTheme` 尚不存在）

- [ ] **Step 3: Implement 在 `src/styles/acks-themes.ts`**

`renderAcksArticle(host, mdHtml, themeId, overrides?)` 内改为：
```ts
const base = getAcksTheme(themeId) ?? getAcksTheme(DEFAULT_TYPOGRAPHY_THEME)
if (!base) return
const t: any = { ...base, ...(overrides ?? {}) }
const stabilized = (globalThis as any).MD?.stabilizeTheme ? (globalThis as any).MD.stabilizeTheme(t) : t
```
后续所有 `t.xxx` 引用改用 `stabilized`（`applyDesignAttrs(stabilized, ...)` 等）。注意 `{...base}` 先复制，避免 stabilize 原地改共享基主题。

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --import tsx --test tests/acks-override-wiring.test.mjs tests/acks-stabilize.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/styles/acks-themes.ts tests/acks-override-wiring.test.mjs tests/acks-stabilize.test.mjs
git commit -m "feat(style): renderAcksArticle 支持 AcksThemeOverrides 并再稳定对比度"
```

---

### Task 3: `styleModeStore`

**Files:**
- Create: `src/store/styleModeStore.ts`
- Test: `tests/style-mode-store.test.mjs`

**Interfaces:**
- Consumes: `DevicePlatform`（Task 1）、`AcksThemeOverrides`（Task 1）
- Produces: `useStyleModeStore`（zustand）
  - state：`platform: DevicePlatform`（'iphone'）、`fitScale: number`（0.73）、`wechatThemeOpen: boolean`（false）、`themeOverrides: AcksThemeOverrides`（`{}`）、`cardVisible: boolean`（true）
  - actions：`setPlatform(p)`、`setFitScale(s)`、`toggleWechatTheme()`、`setWechatThemeOpen(open)`、`setThemeOverrides(o)`、`resetOverrides()`、`setCardVisible(v)`

- [ ] **Step 1: Write the failing test**

`tests/style-mode-store.test.mjs`（仿 `ai-chat-store.test.mjs`）:
```js
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
const { useStyleModeStore } = await import('../src/store/styleModeStore.ts')
const initial = useStyleModeStore.getState()
beforeEach(() => useStyleModeStore.setState(initial, true))
test('初始态', () => {
  const s = useStyleModeStore.getState()
  assert.equal(s.platform, 'iphone'); assert.equal(s.fitScale, 0.73)
  assert.equal(s.wechatThemeOpen, false); assert.deepEqual(s.themeOverrides, {})
  assert.equal(s.cardVisible, true)
})
test('平台/缩放/卡栏 setter', () => {
  const s = useStyleModeStore.getState()
  s.setPlatform('ipad'); s.setFitScale(0.5); s.setCardVisible(false)
  const st = useStyleModeStore.getState()
  assert.equal(st.platform, 'ipad'); assert.equal(st.fitScale, 0.5); assert.equal(st.cardVisible, false)
})
test('主题覆盖 set/reset', () => {
  const s = useStyleModeStore.getState()
  s.setThemeOverrides({ accent: '#123456', radius: 8 })
  assert.deepEqual(useStyleModeStore.getState().themeOverrides, { accent: '#123456', radius: 8 })
  s.resetOverrides()
  assert.deepEqual(useStyleModeStore.getState().themeOverrides, {})
})
test('侧边栏开关', () => {
  const s = useStyleModeStore.getState()
  s.toggleWechatTheme(); assert.equal(useStyleModeStore.getState().wechatThemeOpen, true)
  s.setWechatThemeOpen(false); assert.equal(useStyleModeStore.getState().wechatThemeOpen, false)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/style-mode-store.test.mjs`
Expected: FAIL（模块不存在）

- [ ] **Step 3: Implement `src/store/styleModeStore.ts`**

按 Interfaces 直出（`create<StyleModeState>((set) => ({...}))`，actions 用 `set`）。`toggleWechatTheme` 用 `set(s => ({ wechatThemeOpen: !s.wechatThemeOpen }))`。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --import tsx --test tests/style-mode-store.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/store/styleModeStore.ts tests/style-mode-store.test.mjs
git commit -m "feat(style): styleModeStore（平台/缩放/侧边栏/覆盖/卡栏）"
```

---

### Task 4: `DevicePreviewBar` + `DeviceFrame` 组件

**Files:**
- Create: `src/components/panels/DevicePreviewBar.tsx`
- Create: `src/components/panels/DeviceFrame.tsx`
- Create: `src/styles/device-preview.css`
- Test: `tests/device-components.test.mjs`

**Interfaces:**
- Consumes: `useStyleModeStore`（Task 3）、`deviceWidthFor`/`DevicePlatform`/`DEVICE_LOGICAL_WIDTH`（Task 1）
- Produces:
  - `DevicePreviewBar: React.FC`（读 store：`platform`/`fitScale`/`setPlatform`/`setFitScale`；渲染 3 平台标签 iPhone/android/iPad + 「适配 xx%」）
  - `DeviceFrame: React.FC<{ scrollRef: React.RefObject<HTMLElement>; children: React.ReactNode }>`（读 store：`platform`/`fitScale`；渲染设备外框 + 状态栏/标题栏 + 内部 `style-read-scroll` 承载 `children`，`scrollRef` 挂到滚动容器；宽度 = `deviceWidthFor(platform, fitScale)`）

- [ ] **Step 1: Write the failing test**

`tests/device-components.test.mjs`（源断言）:
```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const bar = readFileSync(new URL('../src/components/panels/DevicePreviewBar.tsx', import.meta.url), 'utf8')
const frame = readFileSync(new URL('../src/components/panels/DeviceFrame.tsx', import.meta.url), 'utf8')
// 常驻头部：3 平台标签 + 适配 + 标题/副标题
for (const t of ['iPhone','android','iPad']) assert.match(bar, new RegExp(t), `平台标签 ${t}`)
assert.match(bar, /真机预览/, '标题')
assert.match(bar, /尺寸按机型逻辑宽度重排/, '副标题')
assert.match(bar, /device-platform-tab/, '平台标签类')
assert.match(bar, /device-fit-scale/, '适配控件类')
assert.doesNotMatch(bar, /onClose|close/, '常驻模式无关闭')
// 设备外框：宽度重排（无 transform）、内部滚动容器 + scrollRef
assert.match(frame, /deviceWidthFor/, '宽度用 deviceWidthFor')
assert.match(frame, /style-read-scroll/, '内部滚动容器')
assert.match(frame, /scrollRef/, '滚动容器 ref 透传')
assert.match(frame, /device-frame/, '外框类')
assert.doesNotMatch(frame, /transform:\s*scale/, '不用 transform 缩放')
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/device-components.test.mjs`
Expected: FAIL（模块不存在）

- [ ] **Step 3: Implement 组件 + `src/styles/device-preview.css`**

`DevicePreviewBar`：flex 行，左标题/副标题，右 3 平台标签（激活态高亮）+「适配 {Math.round(fitScale*100)}%」控件（如 range/步进）。`DeviceFrame`：外框（圆角/描边/阴影，宽度 = `deviceWidthFor(platform, fitScale)`，`margin:0 auto`），状态栏/标题栏装饰，下方 `style-read-scroll`（`ref=scrollRef`，`overflow-y:auto`）承载 `children`。样式写入 `device-preview.css`（复用现有 token 变量）。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --import tsx --test tests/device-components.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/panels/DevicePreviewBar.tsx src/components/panels/DeviceFrame.tsx src/styles/device-preview.css tests/device-components.test.mjs
git commit -m "feat(style): 真机预览头部与设备外框组件"
```

---

### Task 5: `WechatThemePanel` 组件

**Files:**
- Create: `src/components/panels/WechatThemePanel.tsx`
- Create: `src/styles/wechat-theme.css`
- Test: `tests/wechat-theme-panel.test.mjs`

**Interfaces:**
- Consumes: `useStyleModeStore`（Task 3）、`acks-overrides` 全部选项/`randomOverrides`（Task 1）
- Produces: `WechatThemePanel: React.FC<{ onPickStyle?: (id: string) => void }>`（读 store：`wechatThemeOpen`/`themeOverrides`/`setThemeOverrides`/`resetOverrides`/`setWechatThemeOpen`；`!wechatThemeOpen` 返回 null；`预设主题` 标签点选经 `onPickStyle(id)` 回调到 StyleMainPanel）

- [ ] **Step 1: Write the failing test**

`tests/wechat-theme-panel.test.mjs`（源断言）:
```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const s = readFileSync(new URL('../src/components/panels/WechatThemePanel.tsx', import.meta.url), 'utf8')
assert.match(s, /wechat-theme-panel/, '浮层类')
assert.match(s, /wechat-theme-tabs/, '标签页')
for (const t of ['预设主题','自由组合','我的收藏','排版微调']) assert.match(s, new RegExp(t), `标签 ${t}`)
assert.match(s, /wechat-theme-accordion/, '手风琴')
for (const sec of ['配色','文字','元素']) assert.match(s, new RegExp(sec), `分区 ${sec}`)
// token 控件接 store
assert.match(s, /setThemeOverrides/, '控件改覆盖')
assert.match(s, /resetOverrides/, '默认清空覆盖')
assert.match(s, /randomOverrides/, '随机走 randomOverrides')
assert.match(s, /setWechatThemeOpen\(false\)/, '完成/关闭关面板')
// 引用块映射 quoteStyle、代码块/圆角/荧光笔/底色/主题色控件
assert.match(s, /quoteStyle/, '引用块→quoteStyle')
assert.match(s, /RADIUS_OPTIONS|radius/, '圆角')
assert.match(s, /markBg/, '荧光笔')
assert.match(s, /THEME_COLOR_PALETTE|accent/, '主题色')
assert.match(s, /BG_MODE_OPTIONS|bg/, '底色')
assert.doesNotMatch(s, /dangerouslySetInnerHTML/, '不用 innerHTML')
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/wechat-theme-panel.test.mjs`
Expected: FAIL（模块不存在）

- [ ] **Step 3: Implement 组件 + `src/styles/wechat-theme.css`**

浮层 `aside.wechat-theme-panel`（`position:fixed; right:0; top:56px; bottom:58px; width:min(420px,92vw)`，复用 AI 面板定位/背景/滑入动画）。头部「主题」+「自定义组合」徽标 + 关闭 X。标签页：`预设主题`（渲染 43 款预设卡片网格，点选走 `onPickStyle` 回调 props + `resetOverrides`）、`自由组合`（手风琴 token 控件，实时 `setThemeOverrides`）、`我的收藏`（空态占位，无持久化）、`排版微调`（占位）。底部：`随机`（`setThemeOverrides(randomOverrides())`）、`默认`（`resetOverrides()`）、`收藏`（无持久化占位 toast）、`完成`（`setWechatThemeOpen(false)`）。`!wechatThemeOpen` 返回 null。样式写 `wechat-theme.css`。

- [ ] **Step 4: Run test to verify it passes**

Run: `node --import tsx --test tests/wechat-theme-panel.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/panels/WechatThemePanel.tsx src/styles/wechat-theme.css tests/wechat-theme-panel.test.mjs
git commit -m "feat(style): 公众号主题定制浮层面板"
```

---

### Task 6: `StyleMainPanel` 3 段式重构

**Files:**
- Modify: `src/components/panels/StyleMainPanel.tsx`
- Modify: `src/styles/panels.css`
- Test: `tests/style-mode-3section.test.mjs`

**Interfaces:**
- Consumes: `DevicePreviewBar`/`DeviceFrame`（Task 4）、`WechatThemePanel`（Task 5）、`useStyleModeStore`（Task 3）、`randomOverrides` 不需要、`renderAcksArticle` 第 4 参（Task 2）
- Produces: 无（终端组件）

- [ ] **Step 1: Write the failing test**

`tests/style-mode-3section.test.mjs`（源断言）:
```js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const s = readFileSync(new URL('../src/components/panels/StyleMainPanel.tsx', import.meta.url), 'utf8')
// 3 段式：import 组件/store
assert.match(s, /DevicePreviewBar/, '引入 DevicePreviewBar')
assert.match(s, /DeviceFrame/, '引入 DeviceFrame')
assert.match(s, /WechatThemePanel/, '引入 WechatThemePanel')
assert.match(s, /useStyleModeStore/, '引入 useStyleModeStore')
assert.match(s, /style-main-panel/, '容器类')
// 阅读区顶部常驻预览 + 设备外框包裹 ACKS 宿主
assert.match(s, /DevicePreviewBar/, '阅读区顶部渲染 DevicePreviewBar')
assert.match(s, /DeviceFrame/, 'DeviceFrame 包裹 style-read-acks')
assert.match(s, /scrollRef={bodyRef}|bodyRef/, '滚动容器 ref 透传给 DeviceFrame')
// 竖向卡栏 + 上一/下一（移除 10/页分页）
assert.match(s, /style-cards-inner/, '卡栏容器保留')
assert.doesNotMatch(s, /PAGE_SIZE|pageItems|totalPages|pager-btn/, '移除 10/页分页')
assert.match(s, /上一|上一主题|ri-arrow-up-s-line|handlePrevTheme/, '有上一（主题）')
assert.match(s, /下一|handleNextTheme/, '有下一（主题）')
// 公众号区域新增「主题」按钮 + 保留复制按钮
assert.match(s, /toggleWechatTheme/, '主题按钮开浮层')
assert.match(s, /handleCopyWechat/, '保留公众号复制')
// 切主题清空覆盖
assert.match(s, /resetOverrides/, 'pickStyle 清空覆盖')
// 覆盖进渲染
assert.match(s, /renderAcksArticle/, '渲染走 renderAcksArticle')
assert.match(s, /themeOverrides/, '渲染带覆盖（themeOverrides 传入）')
// 显示/隐藏折叠左卡栏
assert.match(s, /setCardVisible|cardVisible/, '显示/隐藏控制卡栏')
// 复制路径不变（基础主题）
assert.match(s, /copyRichText\(renderedHtml\)/, '复制仍走基础 renderedHtml')
const css = readFileSync(new URL('../src/styles/panels.css', import.meta.url), 'utf8')
assert.match(css, /\.style-cards-inner/, '卡栏样式')
// 宽度重排（非 transform）由 Task 1 deviceWidthFor + Task 4 DeviceFrame 无 transform 断言覆盖
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --import tsx --test tests/style-mode-3section.test.mjs`
Expected: FAIL（`DevicePreviewBar` 等未引入、分页仍在）

- [ ] **Step 3: 更新受影响的两个既有断言测试**

`tests/acks-theme-rewire.test.mjs` 第 52-57 行删/改分页断言（PAGE_SIZE/totalPages/ri-arrow-left|right-s-line/pager-btn/ACKS_THEME_IDS.slice），改为竖向卡栏断言（`ACKS_THEME_IDS.map`、无 `pager-btn`）。`tests/style-nav-float-position.test.mjs` 第 17 行改为导航在 `style-panel-inner`、卡片不在其内（卡栏移至左轨）。

```js
// acks-theme-rewire.test.mjs（替换 52-57）
assert.doesNotMatch(smp, /PAGE_SIZE|pager-btn|pageItems|totalPages/, '移除 10/页分页，改竖向卡栏')
assert.match(smp, /ACKS_THEME_IDS\.map/, '卡栏全量渲染')
// style-nav-float-position.test.mjs（替换 17）
assert.match(panel, /className="style-panel-inner"[\s\S]*className="main-nav-float"[\s\S]*style-toolbar/, '导航在 style-panel 内、工具栏之上；卡栏已移至左轨')
```

Run: `node --import tsx --test tests/acks-theme-rewire.test.mjs tests/style-nav-float-position.test.mjs`
Expected: PASS

- [ ] **Step 4: Implement `StyleMainPanel.tsx` + `panels.css`**

布局改：`style-main-panel` 由 `column` 改 `row`——左 `style-cards-wrapper`（含 `style-cards-inner`：竖向 `.style-cards` 全量 43 卡 + 上/下一按钮）＋右 `style-main-col`（`column`）：`read-mode-body`（`DevicePreviewBar` 常驻顶部居中 → `DeviceFrame scrollRef={bodyRef}` 包裹 `style-read-acks`）＋底部 `style-panel`（原 `style-toolbar`：文档样式/显示/导出/关闭/公众号 + 新增「主题」按钮）。
- 删除 `PAGE_SIZE`/`page`/`totalPages`/`pageItems` 分页逻辑；卡栏全量 `ACKS_THEME_IDS.map`。
- 上一/下一（主题）`: handlePrevTheme = () => { const i = ACKS_THEME_IDS.indexOf(activeStyle); if (i>0) pickStyle(ACKS_THEME_IDS[i-1]) }`；`handleNextTheme` 同理 `i<len-1`，并 `scrollIntoView` 选中卡。
- `pickStyle(id)` 现有逻辑 + `useStyleModeStore.getState().resetOverrides()`。
- `renderAcksArticle(el, renderedHtml, activeStyle, themeOverrides)`（`themeOverrides` 为 `useStyleModeStore(s => s.themeOverrides)`）；effect 依赖加 `themeOverrides`。
- `previewVisible` → `cardVisible`（store，默认 true——左侧卡栏常显，符合「3 段式/左侧显示 style-cards-inner」）；`style-cards-wrapper` 折叠类绑定 `cardVisible`。
- `main-nav-float`（章节上一/下一/回顶/全屏）保持 gated 于 `cardVisible`（与旧 `previewVisible` 一致，仅改名）。
- 「显示/隐藏」按钮 `onClick={() => setCardVisible(!cardVisible)}`；「主题」按钮 `onClick={() => toggleWechatTheme()}` 放「公众号」复制按钮旁。
- 底部渲染 `<WechatThemePanel onPickStyle={pickStyle} />`。
- `panels.css`：`.style-cards` 改竖向（`flex-direction:column; overflow-y:auto`），卡栏宽度固定（如 120px），上一/下一按钮样式；`.style-main-panel` 改 `row`；`.style-main-col` 为 `column` 容器。设备预览/外框样式已在 `device-preview.css`（Task 4），本任务仅布局接线。
- 说明：默认 `cardVisible=true` 使左侧卡栏与 `main-nav-float` 默认可见（对齐「3 段式」需求）；`tests/e2e/verify-new-tweaks.mjs:69`「导航默认隐藏」为 e2e 用例（不在默认 `npm test` 门内），如跑 e2e 需同步改为「默认可见」。

- [ ] **Step 5: Run test to verify it passes**

Run: `node --import tsx --test tests/style-mode-3section.test.mjs tests/acks-theme-rewire.test.mjs tests/style-nav-float-position.test.mjs tests/style-panel-outline.test.mjs`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/components/panels/StyleMainPanel.tsx src/styles/panels.css tests/style-mode-3section.test.mjs tests/acks-theme-rewire.test.mjs tests/style-nav-float-position.test.mjs
git commit -m "feat(style): 样式模式 3 段式重构（竖卡栏/真机预览/主题浮层接线）"
```

---

### Task 7: 收尾校验（typecheck + 全量单测 + 样式接线断言）

**Files:**
- Test: `tests/style-mode-final.test.mjs`（可选，合并进现有断言文件的补充）

**Interfaces:**
- Consumes: 全部

- [ ] **Step 1: 全量类型检查与单测**

Run: `npm run typecheck && npm run test`
Expected: PASS（typecheck 无错；`tests/*.test.mjs` 全部通过）

- [ ] **Step 2: 补样式接线断言（如有缺口）**

Run: `node --import tsx --test tests/style-mode-3section.test.mjs tests/device-components.test.mjs tests/wechat-theme-panel.test.mjs`
Expected: PASS（若上一步已覆盖则跳过）

- [ ] **Step 3: 人工冒烟清单（记录在 commit message 或注释）**

确认：样式模式 3 段式；卡栏竖向可滚动、上一/下一跳转选中；真机预览 3 平台切换、适配宽度重排、内部滚动；公众号「主题」按钮开右侧浮层、token 控件实时换肤；切主题清覆盖、默认清空、完成关面板；复制/导出/大纲/章节导航不变；非样式模式无回归。

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore(style): 样式模式 3 段式收尾校验"
```

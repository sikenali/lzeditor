// tests/wechat-custom-feature.test.mjs
// 重点测试：编辑器里公众号（微信）自定义功能。
// 1) 运行时模拟 styleModeStore（自定义主题覆盖 / 排版微调）——每个控件操作后状态真实转移
// 2) 运行时验证 randomOverrides 只产出合法域内的值（随机主题不会写坏样式）
// 3) 静态审计 renderAcksArticle 覆盖应用路径（强调色派生 / 微调映射 / data-attribute）
//    —— 因 ACKS 引擎走 import.meta.glob（Vite 专属）无法在 node 直接跑，用静态断言确认接线完整
// 4) 静态审计面板每个自定义控件 → 对应 store 动作（含自定义取色器 / 微调滑杆 / 开关）
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { Window } from 'happy-dom'

// happy-dom 全局（同其它 node 测试）
const w = new Window()
Object.assign(globalThis, {
  window: w, document: w.document, navigator: w.navigator,
  localStorage: w.localStorage, sessionStorage: w.sessionStorage,
  HTMLElement: w.HTMLElement, Node: w.Node, Element: w.Element,
  CustomEvent: w.CustomEvent, Event: w.Event, EventTarget: w.EventTarget,
  getComputedStyle: w.getComputedStyle.bind(w),
  requestAnimationFrame: (cb) => setTimeout(cb, 0), cancelAnimationFrame: (id) => clearTimeout(id),
  matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false } }),
})

const { useStyleModeStore } = await import('../src/store/styleModeStore.ts')
const { randomOverrides, THEME_COLOR_PALETTE, BG_MODE_OPTIONS, QUOTE_STYLE_OPTIONS, DIVIDER_STYLE_OPTIONS, EMPHASIS_OPTIONS, HIGHLIGHT_OPTIONS, CODE_BLOCK_OPTIONS, RADIUS_OPTIONS, HEADING_STYLE_OPTIONS } = await import('../src/styles/acks-overrides.ts')

const sm = () => useStyleModeStore.getState()

// ── 1. 样式模式 store：自定义主题覆盖 / 排版微调 / 面板状态 ───────────────
test('自定义主题覆盖：setThemeOverrides 替换、resetOverrides 清空', () => {
  sm().resetOverrides()
  assert.deepEqual(sm().themeOverrides, {}, '初始覆盖为空')
  sm().setThemeOverrides({ accent: '#e5443d', quoteStyle: 'card' })
  assert.equal(sm().themeOverrides.accent, '#e5443d', '设主题色 → 状态变（反馈 = 预览变色）')
  assert.equal(sm().themeOverrides.quoteStyle, 'card', '设引用样式 → 状态变')
  sm().resetOverrides()
  assert.deepEqual(sm().themeOverrides, {}, '默认 → 清空覆盖（反馈 = 回基础主题）')
})

test('排版微调：setFineTuning 只改传入字段、其余保留（patch 合并）', () => {
  sm().resetFineTuning()
  assert.equal(sm().fineTuning.bodyFontSize, 16, '默认正文字号 16')
  assert.equal(sm().fineTuning.lineHeightOverride, 1.75, '默认行距 1.75')
  // 只改正文字号，行距/段落间距/字距必须保留
  sm().setFineTuning({ bodyFontSize: 22 })
  assert.equal(sm().fineTuning.bodyFontSize, 22, '正文字号 → 22（反馈 = 预览字号变）')
  assert.equal(sm().fineTuning.lineHeightOverride, 1.75, '行距保留（patch 合并不丢字段）')
  assert.equal(sm().fineTuning.paragraphGap, 1.1, '段落间距保留')
  assert.equal(sm().fineTuning.letterSpacing, 0, '字距保留')
  // 公众号兼容开关
  sm().setFineTuning({ firstLineIndent: true })
  assert.equal(sm().fineTuning.firstLineIndent, true, '首行缩进 → 开（反馈 = 预览缩进）')
  sm().setFineTuning({ wechatSectionHeading: false })
  assert.equal(sm().fineTuning.wechatSectionHeading, false, '微信 section 标题 → 关')
  sm().setFineTuning({ linksToReferences: false })
  assert.equal(sm().fineTuning.linksToReferences, false, '链接转参考资料 → 关')
})

test('排版微调重置回默认，不残留用户改动', () => {
  sm().setFineTuning({ bodyFontSize: 28, firstLineIndent: true, letterSpacing: 4 })
  sm().resetFineTuning()
  assert.equal(sm().fineTuning.bodyFontSize, 16, '重置 → 正文字号 16')
  assert.equal(sm().fineTuning.firstLineIndent, false, '重置 → 首行缩进关')
  assert.equal(sm().fineTuning.letterSpacing, 0, '重置 → 字距 0')
})

test('面板/设备状态：平台、缩放、浮层开关、卡片显隐都驱动状态', () => {
  sm().setPlatform('android')
  assert.equal(sm().platform, 'android', '切平台 → 状态变（反馈 = 设备画布切换）')
  sm().setFitScale(0.85)
  assert.equal(sm().fitScale, 0.85, '缩放 → 状态变')
  sm().toggleWechatTheme()
  assert.equal(sm().wechatThemeOpen, true, '点主题 → 浮层开（反馈 = 面板出现）')
  sm().setWechatThemeOpen(false)
  assert.equal(sm().wechatThemeOpen, false, '关闭 → 浮层关')
  sm().setCardVisible(true)
  assert.equal(sm().cardVisible, true, '卡片栏显隐 → 状态变')
  sm().setDevicePreviewOpen(false)
  assert.equal(sm().devicePreviewOpen, false, '设备预览开关 → 状态变')
})

// ── 2. randomOverrides 只产出合法域内的值 ────────────────────────────────
test('随机主题多次生成：每个字段都在合法域内（不会写坏样式）', () => {
  for (let i = 0; i < 60; i++) {
    const o = randomOverrides()
    assert.ok(THEME_COLOR_PALETTE.includes(o.accent), `accent 必须来自色板（第 ${i} 次）`)
    assert.ok(BG_MODE_OPTIONS.some((b) => b.bg === o.bg), `bg 必须是浅/纸/深之一（第 ${i} 次）`)
    if (o.emphasis) assert.ok(EMPHASIS_OPTIONS.some((e) => e.id === o.emphasis), `emphasis 合法（第 ${i} 次）`)
    if (o.markBg) assert.ok(/^#[0-9a-fA-F]{6}$/.test(o.markBg), `markBg 是 6 位 hex（第 ${i} 次）`)
    if (o.quoteStyle) assert.ok(QUOTE_STYLE_OPTIONS.some((q) => q.id === o.quoteStyle), `quoteStyle 合法（第 ${i} 次）`)
    if (o.dividerStyle) assert.ok(DIVIDER_STYLE_OPTIONS.some((d) => d.id === o.dividerStyle), `dividerStyle 合法（第 ${i} 次）`)
    if (o.radius != null) assert.ok(RADIUS_OPTIONS.includes(o.radius), `radius 合法（第 ${i} 次）`)
    if (o.codeBlockBg) assert.ok(CODE_BLOCK_OPTIONS.some((c) => c.codeBlockBg === o.codeBlockBg), `codeBlockBg 合法（第 ${i} 次）`)
    if (o.h1Style) assert.ok(['center', 'left'].includes(o.h1Style), `h1Style 合法（第 ${i} 次）`)
    if (o.headingMark) assert.ok(['bar', 'plain', 'underline', 'dot', 'band', 'pill'].includes(o.headingMark), `headingMark 合法（第 ${i} 次）`)
  }
  // 覆盖可重复产出不同主题（随机性不是恒等）
  const seen = new Set(Array.from({ length: 40 }, () => JSON.stringify(randomOverrides())))
  assert.ok(seen.size > 1, '随机主题应有多样性（不恒等）')
})

// ── 3. renderAcksArticle 覆盖应用路径（静态审计，Vite 专属导入故不能跑） ──
const themes = readFileSync(new URL('../src/styles/acks-themes.ts', import.meta.url), 'utf8')

test('自定义覆盖真正应用到渲染输出（强调色派生 / 微调映射 / data-attribute）', () => {
  // 强调色派生：改 accent 必须联动引用/代码块/表头/斑马纹/边框/荧光笔底色
  assert.match(themes, /if \(overrides\?\.accent && MD\?\.mix\)/, '有强调色时走派生分支')
  for (const field of ['quoteBg', 'codeBlockBg', 'thBg', 'zebra', 'border', 'markBg', 'link']) {
    assert.match(themes, new RegExp(`t\\.${field}\\s*=`), `强调色派生字段 ${field}`)
  }
  // 排版微调字段名映射
  assert.match(themes, /if \(overrides\?\.bodyFontSize != null\) t\.bodySize = overrides\.bodyFontSize/, '正文字号 → bodySize')
  assert.match(themes, /if \(overrides\?\.lineHeightOverride != null\) t\.lineHeight = overrides\.lineHeightOverride/, '行距 → lineHeight')
  assert.match(themes, /if \(overrides\?\.letterSpacing != null\) t\.letterSpacing = overrides\.letterSpacing/, '字距 → letterSpacing')
  // 引擎无 token 的样式走门面 data-attribute + 预览 CSS 区分
  for (const attr of ['imageStyle', 'headingStyle', 'accent', 'highlight', 'radius', 'ptIndent', 'ptGap', 'wechatHeadings']) {
    assert.match(themes, new RegExp(`dataset\\.${attr}\\s*=`), `data-attribute ${attr} 写入渲染输出`)
  }
  // 覆盖合并进主题对象（不原地改共享基主题）→ radius/markBg 等 token 经合并进引擎
  assert.match(themes, /const t: any = \{ \.\.\.base, \.\.\.overrides \}/, '覆盖合并在副本上')
  assert.match(themes, /t\.radius\s*=|dataset\.radius/, 'radius 覆盖进引擎/门面')
  assert.match(themes, /t\.markBg\s*=|overrides\?\.markBg/, '荧光笔覆盖进引擎')
  // 挂载后执行微信兼容/参考资料（读最终布局）
  assert.match(themes, /applyFineTuningPostRender\(doc, overrides\)/, '微信兼容/参考资料在挂载后执行')
})

test('公众号兼容（微信 section 标题 / 链接转参考资料）逻辑真实实现', () => {
  // 微信兼容：h2/h3 抽成 <section class="ms-hd">，保留 id（大纲跳转不失效），复制计算样式
  assert.match(themes, /if \(overrides\.wechatSectionHeading\)/, '微信 section 开关有分支')
  assert.match(themes, /section\.className = tag === 'h2' \? 'ms-hd ms-hd--h2' : 'ms-hd ms-hd--h3'/, 'h2/h3 → ms-hd section（保真）')
  assert.match(themes, /if \(el\.id\) section\.id = el\.id/, 'section 保留 id（锚点不失效）')
  assert.match(themes, /copyComputedTextStyles\(el, section\)/, '复制计算样式保真外观')
  assert.match(themes, /el\.replaceWith\(section\)/, '替换原标题为 section')
  // 链接转文末参考资料：行内 <a> → 文字 + <sup>[n]</sup>，文末按序汇总
  assert.match(themes, /if \(overrides\.linksToReferences\)/, '链接转参考资料有分支')
  assert.match(themes, /sup\.className = 'md-ref-marker'/, '行内引用标记 <sup>[n]</sup>')
  assert.match(themes, /refList\.className = 'md-refs'/, '文末参考资料容器')
  assert.match(themes, /doc\.appendChild\(refList\)/, '参考资料追加到文末')
})

// ── 4. 面板每个自定义控件 → 对应 store 动作 ─────────────────────────────
const panel = readFileSync(new URL('../src/components/panels/WechatThemePanel.tsx', import.meta.url), 'utf8')
const smp = readFileSync(new URL('../src/components/panels/StyleMainPanel.tsx', import.meta.url), 'utf8')
const exportDialog = readFileSync(new URL('../src/components/panels/ExportDialog.tsx', import.meta.url), 'utf8')

test('自定义主题面板：每个控件都驱动对应 store 动作（有反馈）', () => {
  // 自定义取色器（调色板外 hex → 视为「自定义」，色板加号显示该色并打勾）
  assert.match(panel, /type="color"/, '自定义取色器存在')
  assert.match(panel, /onChange=\{\(e\) => patchOverride\(\{ accent: e\.target\.value \}\)\}/, '取色器 → patchOverride accent')
  assert.match(panel, /isCustomAccent/, '自定义色判定逻辑存在')
  assert.match(panel, /patchOverride\(\{ accent: color \}\)/, '色板 → patchOverride accent')
  assert.match(panel, /patchOverride\(\{ bg: opt\.bg \}\)/, '底色选项 → patchOverride bg')
  // 标题样式：applyHeadingOption 同时写 h1Style + headingMark
  assert.match(panel, /const applyHeadingOption/, '标题样式处理器存在')
  assert.match(panel, /if \(opt\.h1Style\) patch\.h1Style = opt\.h1Style/, '标题样式写 h1Style')
  assert.match(panel, /if \(opt\.headingMark\) patch\.headingMark = opt\.headingMark/, '标题样式写 headingMark')
  assert.match(panel, /onClick=\{\(\) => applyHeadingOption\(opt\)\}/, '标题选项 → applyHeadingOption')
  for (const field of ['quoteStyle', 'emphasis', 'markBg', 'dividerStyle', 'codeBlockBg', 'imageStyle', 'radius']) {
    assert.match(panel, new RegExp(`patchOverride\\(\\{ ${field}:`), `控件写覆盖字段 ${field}`)
  }
  // 底部操作
  assert.match(panel, /randomOverrides\(\)/, '随机 → randomOverrides')
  assert.match(panel, /resetOverrides\(\)/, '默认 → resetOverrides')
  assert.match(panel, /setWechatThemeOpen\(false\)/, '应用/关闭 → 关浮层')
})

test('排版微调面板：滑杆/开关都驱动 setFineTuning', () => {
  // 滑杆（range）→ setFineTuning 对应字段
  for (const field of ['bodyFontSize', 'lineHeightOverride', 'paragraphGap', 'letterSpacing']) {
    assert.match(panel, new RegExp(`setFt\\(\\{ ${field}: v \\}\\)`), `微调滑杆 → setFineTuning ${field}`)
  }
  // 开关（公众号兼容）→ setFineTuning
  for (const field of ['firstLineIndent', 'wechatSectionHeading', 'linksToReferences']) {
    assert.match(panel, new RegExp(`setFt\\(\\{ ${field}: v \\}\\)`), `微调开关 → setFineTuning ${field}`)
  }
  assert.match(panel, /resetFt/, '重置默认 → resetFineTuning')
  // 滑杆必须约束在合法范围（正文字号 12-28、行距 1-2.5）
  assert.match(panel, /min=\{12\} max=\{28\}/, '正文字号范围 12-28px')
  assert.match(panel, /min=\{1\.0\} max=\{2\.5\}/, '行距范围 1-2.5')
})

// ── 5. 复制/导出现在带自定义覆盖（预览所见即所得） ───────────────────────
test('复制/导出带自定义覆盖（不再丢失，与预览一致）', () => {
  // 共用底层：applyOverridesToTheme 供渲染与复制/导出共用（所见即所得）
  assert.match(themes, /export function applyOverridesToTheme\(base: any, overrides\?: AcksThemeOverrides\)/, '覆盖合并底层（预览/复制/导出共用）')
  assert.match(themes, /export function renderAcksArticleInlineHtml\(mdHtml: string, themeId: string, overrides\?: AcksThemeOverrides\)/, '内联渲染器存在')
  // 内联计算样式：公众号剥 <style>，主题必须内联到元素
  assert.match(themes, /window\.getComputedStyle\(el\)/, '内联用 getComputedStyle')
  assert.match(themes, /INLINE_STYLE_PROPS/, '内联样式属性集')
  assert.match(themes, /document\.body\.removeChild\(host\)/, '内联后清理离屏容器')
  // 复制：带自定义覆盖渲染并内联，与预览一致
  assert.match(smp, /renderAcksArticleInlineHtml\(articleHtml, activeStyle, effectiveOverrides\)/, '复制走带自定义覆盖的主题文章')
  assert.match(smp, /copyRichText\(themedHtml\)/, '复制内联主题 HTML')
  // 导出：有自定义覆盖时内容 = 带覆盖渲染的主题文章；md 始终源码
  assert.match(exportDialog, /hasCustomOverrides/, '导出判断是否有自定义覆盖')
  assert.match(exportDialog, /renderAcksArticleInlineHtml\(html, themeId, effectiveOverrides\)/, '导出带自定义覆盖')
  assert.match(exportDialog, /format === 'md'\s*\?\s*mdSource/, 'md 格式始终导出源码')
  assert.match(exportDialog, /DEFAULT_FINE_TUNING/, '微调与默认比较（判断是否自定义）')
})

// 门面：ACKS 43 款排版主题引擎（Task 1 已 vendor 进 src/vendor/acks/engine/）。
// 消费方：Task 5（typography-themes）、Task 6（exportService）、Task 8（排版界面 / SidebarPreview）。
// 职责：把 ACKS 引擎暴露为类型化 API（getAcksTheme/ACKS_THEME_IDS/renderAcksArticle/resolveThemeAssets/injectAcksCss），
//       并 hydrate 签名 SVG 原始文本 + 挂载 THEME_ASSETS（applyDecorations 依赖裸全局）。
// 注意：本文件执行副作用（import 引擎、挂全局 THEME_ASSETS、回填 MD.SIGNATURES[k].svg）。

// @ts-ignore —— vendor JS 无类型声明，side-effect import（等价 ACKS 构建产物）；若 tsc 报缺声明，改补 src/vendor/acks/engine/index.d.ts
import '../vendor/acks/engine/index.js'
import glassRibbon from '../vendor/acks/engine/assets/glass-ribbon.png'
import inkGesture from '../vendor/acks/engine/assets/ink-gesture.png'
import paperEdge from '../vendor/acks/engine/assets/paper-edge.png'
import articleCss from '../vendor/acks/engine/article.css?raw'
import milestoneBaseCss from '../vendor/acks/engine/milestone-base.css?raw'
import milestoneGeneratedCss from '../vendor/acks/engine/milestone-generated.css?raw'
import themeRevisionCss from '../vendor/acks/engine/theme-revision.css?raw'
import themeCatalogCss from '../vendor/acks/engine/theme-catalog.css?raw'
import { type AcksTheme, DEFAULT_TYPOGRAPHY_THEME } from './acks-mapping'
import type { AcksThemeOverrides } from './acks-overrides'
import { normalizeForRender, reStabilizeContrast } from './acks-stabilize'
const MD: any = (globalThis as any).MD
const RENDER: any = (globalThis as any).ACKS_RENDER
const THEME_ASSETS: Record<string, string> = { 'glass-ribbon': glassRibbon, 'ink-gesture': inkGesture, 'paper-edge': paperEdge }
// ACKS 的 applyDecorations 用裸全局 THEME_ASSETS，需在建 DOM 前挂到全局。
;(globalThis as any).THEME_ASSETS = THEME_ASSETS

// hydrate signature.svg —— applyDecorations 读 MD.SIGNATURES[k].svg（原始 SVG 文本，replaceAll 换色）。
// 30 个 type:"svg" 签名用 import.meta.glob(?raw) 载入，按 file 名回填到 MD.SIGNATURES。
const signatureSvgs: Record<string, string> = import.meta.glob(
  '../vendor/acks/engine/theme-signatures/*.svg',
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>
const signatures: Record<string, any> = MD?.SIGNATURES ?? {}
for (const [p, svg] of Object.entries(signatureSvgs)) {
  const fname = p.split('/').pop()!
  for (const sig of Object.values(signatures)) {
    if (sig?.type === 'svg' && sig.file === fname && !sig.svg) sig.svg = svg
  }
}

export function getAcksTheme(id: string): AcksTheme | undefined {
  return MD?.THEMES?.[id]
}

export const ACKS_THEME_IDS: string[] = MD ? Object.keys(MD.THEMES) : []

export function resolveThemeAssets(root: HTMLElement): void {
  root.querySelectorAll<HTMLImageElement>('img[data-theme-asset]').forEach((img) => {
    const key = img.getAttribute('data-theme-asset')
    if (key && THEME_ASSETS[key]) img.src = THEME_ASSETS[key]
  })
}

// ACKS 引擎 CSS 是静态导入，拼接一次缓存；renderAcksArticle 每次都会调用 injectAcksCss，
// 用已写入值比对，避免每次渲染都重写 ~130KB 的 textContent。
const ACKS_THEME_CSS = [articleCss, milestoneBaseCss, milestoneGeneratedCss, themeRevisionCss, themeCatalogCss].join('\n')
let lastInjectedCss: string | null = null

export function injectAcksCss(): void {
  let el = document.getElementById('lz-acks-theme-css') as HTMLStyleElement | null
  if (!el) {
    el = document.createElement('style')
    el.id = 'lz-acks-theme-css'
    document.head.appendChild(el)
  }
  // 只在内容真正变化时写 textContent（卸载时不移除节点，评审判定无害，保留）。
  if (lastInjectedCss === ACKS_THEME_CSS) return
  el.textContent = ACKS_THEME_CSS
  lastInjectedCss = ACKS_THEME_CSS
}

/** 在基础主题副本上合并自定义覆盖 + 派生强调色 + 映射排版微调字段。
 *  renderAcksArticle（预览）与 renderAcksArticleInlineHtml（复制/导出）共用，
 *  保证预览所见 = 复制/导出所得。不原地改共享基主题。 */
export function applyOverridesToTheme(base: any, overrides?: AcksThemeOverrides): any {
  const MD = (globalThis as any).MD
  const t: any = { ...base, ...overrides }

  // 排版微调：面板字段名与引擎 token 不同，先映射再交给 stabilize/paintTokens。
  if (overrides?.bodyFontSize != null) t.bodySize = overrides.bodyFontSize
  if (overrides?.lineHeightOverride != null) t.lineHeight = overrides.lineHeightOverride
  if (overrides?.letterSpacing != null) t.letterSpacing = overrides.letterSpacing

  // 主题色：除了引擎默认的标题装饰/强调色，引用、代码块、表头、斑马纹等底色也从
  // 当前强调色派生，避免「换了主题色只有一处变」。
  if (overrides?.accent && MD?.mix) {
    const accent = overrides.accent
    const dark = MD.luminance(t.bg) < 0.4
    t.accent = accent
    t.accent2 = t.accent2 || accent
    t.link = accent
    t.quoteBorder = accent
    t.quoteBg = MD.mix(t.bg, accent, dark ? 0.22 : 0.08)
    t.quoteText = t.text
    t.codeBlockBg = overrides.codeBlockBg ?? MD.mix(t.bg, accent, dark ? 0.28 : 0.07)
    t.codeBlockText = overrides.codeBlockText ?? t.text
    t.thBg = MD.mix(t.bg, accent, dark ? 0.24 : 0.12)
    t.zebra = MD.mix(t.bg, accent, 0.035)
    t.border = MD.mix(t.bg, accent, dark ? 0.32 : 0.2)
    t.markBg = overrides.markBg ?? MD.mix(t.bg, accent, dark ? 0.34 : 0.2)
    if (overrides.emphasis === 'body') t.emphasis = t.text
    else if (overrides.emphasis === 'accent') t.emphasis = accent
  }
  return t
}

export function renderAcksArticle(host: HTMLElement, mdHtml: string, themeId: string, overrides?: AcksThemeOverrides): void {
  const base = getAcksTheme(themeId) ?? getAcksTheme(DEFAULT_TYPOGRAPHY_THEME)
  if (!base) return
  // 在副本上合并覆盖（不原地改共享基主题），normalizeForRender 解析 emphasis 语义模式/
  // 深底 bg 覆盖重算 zebra，再调引擎全局 MD.stabilizeTheme 稳定对比度，
  // 最后经 reStabilizeContrast 就最终 bg 再校正深底正文可读性（引擎零改动）。
  const t = applyOverridesToTheme(base, overrides)

  const prepared = normalizeForRender(t, overrides)
  const stabilized = (globalThis as any).MD?.stabilizeTheme ? (globalThis as any).MD.stabilizeTheme(prepared) : prepared
  const final = reStabilizeContrast(stabilized)
  const doc = document.createElement('section')
  doc.className = final.milestoneKey ? 'ms-doc' : 'md-doc'
  if (final.milestoneKey) doc.dataset.milestone = `${final.milestoneKey}-${final.milestoneVariant || 'light'}`
  doc.dataset.revision = String(final.themeVersion || 1)
  doc.dataset.profile = final.editorialProfile || 'legacy'
  // 图片样式/具体标题样式：引擎无对应 token，改由门面属性 + 预览 CSS（device-preview.css）呈现，
  // 使「常规图注/拍立得」「13 种标题样式」在预览中真正可区分（引擎源码零改动）。
  doc.dataset.imageStyle = overrides?.imageStyle ?? 'normal'
  if (overrides?.headingStyle) doc.dataset.headingStyle = overrides.headingStyle
  doc.dataset.accent = overrides?.accent ? 'custom' : 'theme'
  doc.dataset.highlight = overrides?.markBg && overrides.markBg !== 'transparent' ? 'on' : 'off'
  doc.dataset.radius = overrides?.radius != null ? 'custom' : 'theme'
  doc.dataset.ptIndent = overrides?.firstLineIndent ? 'on' : 'off'
  doc.dataset.ptGap = overrides?.paragraphGap != null ? 'on' : 'off'
  doc.dataset.wechatHeadings = overrides?.wechatSectionHeading ? 'on' : 'off'
  doc.innerHTML = mdHtml
  doc.querySelectorAll('p').forEach((n) => n.classList.add('md-p'))
  doc.querySelectorAll('blockquote').forEach((n) => n.classList.add('md-bq'))
  doc.querySelectorAll('table').forEach((n) => n.classList.add('md-table'))
  doc.querySelectorAll('hr').forEach((n) => n.classList.add('md-hr'))
  doc.querySelectorAll('img').forEach((n) => n.classList.add('md-img'))
  doc.querySelectorAll('code').forEach((n) => n.classList.add('md-ci'))
  doc.querySelectorAll('pre').forEach((n) => n.classList.add('md-pre'))
  RENDER.applyDesignAttrs(doc, final)
  RENDER.applyDecorations(doc, final)
  RENDER.applyLayout(doc, final)
  RENDER.paintTokens(doc, final)
  resolveThemeAssets(doc)
  host.replaceChildren(doc)
  // 微信兼容/参考资料需要读计算样式与最终布局，必须在挂载后执行。
  applyFineTuningPostRender(doc, overrides)
  injectAcksCss()
}

// 公众号粘贴/导出的内联样式属性集（与 exportService 的 inlineEl 一致，另加背景/投影/缩进）。
// 微信后台会剥掉 <style> 与外部 CSS，只保留元素内联样式；ACKS 主题是 CSS 变量 + head <style>
// 规则，故必须把计算后的样式内联到每个元素，主题才会跟着粘贴/导出走。
const INLINE_STYLE_PROPS = [
  'color', 'backgroundColor', 'background', 'fontSize', 'fontWeight', 'fontStyle',
  'fontFamily', 'lineHeight', 'letterSpacing', 'textDecoration', 'textAlign',
  'textIndent', 'whiteSpace', 'display', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight',
  'marginTop', 'marginBottom', 'marginLeft', 'marginRight',
  'borderTopWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderRightWidth',
  'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'borderRightColor',
  'borderStyle', 'borderRadius', 'boxShadow', 'overflow',
]

/** 渲染带自定义覆盖的主题文章并内联计算样式，返回自包含 HTML。
 *  预览（renderAcksArticle）与复制/导出共用 applyOverridesToTheme，保证所见即所得。 */
export function renderAcksArticleInlineHtml(mdHtml: string, themeId: string, overrides?: AcksThemeOverrides): string {
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-99999px;top:0;width:800px;z-index:-1'
  document.body.appendChild(host)
  renderAcksArticle(host, mdHtml, themeId, overrides)
  const walk = (node: Node): void => {
    if (node.nodeType !== 1) return
    const el = node as HTMLElement
    try {
      const cs = window.getComputedStyle(el)
      const parts: string[] = []
      for (const p of INLINE_STYLE_PROPS) {
        const val = cs.getPropertyValue(p)
        if (val && val !== 'normal' && val !== 'none' && val !== '0px' && val !== 'auto' && !val.startsWith('0em')) {
          parts.push(`${p}:${val}`)
        }
      }
      if (parts.length) el.style.cssText += parts.join(';')
    } catch (e) {
      // 内联失败不阻断复制/导出（回退为未内联的主题结构）
    }
    for (const child of Array.from(el.childNodes)) walk(child)
  }
  walk(host)
  const html = host.innerHTML
  document.body.removeChild(host)
  return html
}

/** 渲染带自定义覆盖的主题文章，返回主题化 HTML + 根 CSS 变量。
 *  阅读模式/历史预览用：把 vars 挂到容器上，子元素即可解析主题色/字体/间距，
 *  与即时预览同源（#91/#92 统一渲染管线）。比内联版轻量。 */
export function renderAcksArticleWithVars(mdHtml: string, themeId: string, overrides?: AcksThemeOverrides): { html: string; vars: Record<string, string> } {
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-99999px;top:0;width:800px;z-index:-1'
  document.body.appendChild(host)
  renderAcksArticle(host, mdHtml, themeId, overrides)
  const html = host.innerHTML
  const vars: Record<string, string> = {}
  for (const prop of Array.from(host.style) as string[]) {
    if (prop.startsWith('--')) vars[prop] = host.style.getPropertyValue(prop)
  }
  document.body.removeChild(host)
  return { html, vars }
}

/** 把计算样式里与排版相关的一批属性复制到目标元素（微信兼容 section 保真外观）。 */
function copyComputedTextStyles(from: Element, to: HTMLElement): void {
  const cs = getComputedStyle(from)
  const props = [
    'fontSize', 'fontWeight', 'fontFamily', 'lineHeight', 'letterSpacing',
    'color', 'textAlign', 'backgroundColor', 'borderLeft', 'borderRight',
    'borderTop', 'borderBottom', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'borderRadius',
    'display', 'width', 'boxShadow', 'textTransform', 'textIndent', 'fontStyle',
  ]
  for (const p of props) {
    const v = cs.getPropertyValue(p)
    if (v) (to.style as any)[p] = v
  }
}

/** 排版微调后处理：微信兼容模式包裹 heading，链接转文末参考。 */
export function applyFineTuningPostRender(
  doc: HTMLElement,
  overrides: AcksThemeOverrides | undefined,
): void {
  if (!overrides) return
  const docEl = doc.querySelector('.md-doc') || doc.querySelector('.ms-doc') || doc
  // 微信兼容模式：把 h2/h3 抽出再包一层 <section class="ms-hd">，复制计算样式保真外观，
  // 并保留 id（大纲跳转/锚点不失效）。标题装饰伪元素由预览 CSS 按 data-heading-style 补回。
  if (overrides.wechatSectionHeading) {
    for (const tag of ['h2', 'h3'] as const) {
      doc.querySelectorAll(tag).forEach((el) => {
        const section = document.createElement('section')
        section.className = tag === 'h2' ? 'ms-hd ms-hd--h2' : 'ms-hd ms-hd--h3'
        if (el.id) section.id = el.id
        copyComputedTextStyles(el, section)
        Array.from(el.childNodes).forEach((n) => section.appendChild(n.cloneNode(true)))
        el.replaceWith(section)
      })
    }
  }
  // 链接自动转为文末参考资料：行内链接 → 文字 + <sup>[n]</sup>，文末按序汇总。
  if (overrides.linksToReferences) {
    const links = new Map<string, string>()
    doc.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
      const href = a.getAttribute('href') || ''
      if (!href || href.startsWith('http') || !links.has(href)) links.set(href, a.textContent || href)
    })
    if (links.size > 0) {
      const refList = document.createElement('div')
      refList.className = 'md-refs'
      let i = 1
      const byHref = new Map<string, number>()
      for (const [href] of links) byHref.set(href, i++)
      // 行内链接替换为引用标记，保留链接文本（去掉 href 避免跳走）
      doc.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
        const href = a.getAttribute('href') || ''
        const idx = byHref.get(href)
        if (!idx) return
        const frag = document.createDocumentFragment()
        frag.appendChild(document.createTextNode(a.textContent || href))
        const sup = document.createElement('sup')
        sup.className = 'md-ref-marker'
        sup.textContent = `[${idx}]`
        frag.appendChild(sup)
        a.replaceWith(frag)
      })
      for (const [href, text] of links) {
        const p = document.createElement('p')
        p.className = 'md-ref'
        p.innerHTML = `<sup>[${byHref.get(href)}]</sup> ${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}`
        refList.appendChild(p)
      }
      doc.appendChild(refList)
    }
  }
  void docEl
}

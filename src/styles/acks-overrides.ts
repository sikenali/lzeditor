// ACKS 主题覆盖域：引擎受控字段的类型 + 控件选项 + 随机组合（纯逻辑，无 React/CSS）

export type QuoteStyle = 'leftbar' | 'card' | 'box' | 'plain'
export type H1Style = 'center' | 'left'
export type HeadingMark = 'bar' | 'plain' | 'underline' | 'dot' | 'band' | 'pill'
export type DividerStyle = 'dashed' | 'solid' | 'ornament' | 'dots' | 'wave'
// 同名运行时导出：tests/*.mjs 以 ESM 具名导入这些类型名，需实际导出存在
export const QuoteStyle: readonly QuoteStyle[] = ['leftbar', 'card', 'box', 'plain']
export const H1Style: readonly H1Style[] = ['center', 'left']
export const HeadingMark: readonly HeadingMark[] = ['bar', 'plain', 'underline', 'dot', 'band', 'pill']
export const DividerStyle: readonly DividerStyle[] = ['dashed', 'solid', 'ornament', 'dots', 'wave']

/** 引擎实际读取的主题覆盖字段（不在 AcksTheme 接口内，故单独显式定义） */
export interface AcksThemeOverrides {
  accent?: string
  bg?: string
  emphasis?: 'body' | 'accent'
  markBg?: string
  quoteStyle?: QuoteStyle
  h1Style?: H1Style
  headingMark?: HeadingMark
  dividerStyle?: DividerStyle
  codeBlockBg?: string
  codeBlockText?: string
  radius?: number
  // 图片样式（引擎无 imageStyle token；门面层以 data-image-style 属性 + 预览 CSS 实现常规图注/拍立得）
  imageStyle?: 'normal' | 'polaroid'
  // 具体标题样式 id（hs-1..hs-13）：用于门面层 data-heading-style，区分引擎标记无法表达的同族变体（粗/细/双线/荧光/编号/胶带等）
  headingStyle?: string
  // ── 排版微调 ──
  /** 正文字号，单位 px，范围 12–28 */
  bodyFontSize?: number
  /** 行距倍率，范围 1.0–2.5 */
  lineHeightOverride?: number
  /** 引擎直接读取的正文字号（由 bodyFontSize 映射） */
  bodySize?: number
  /** 引擎直接读取的行距（由 lineHeightOverride 映射） */
  lineHeight?: number
  /** 段落间距（margin-bottom），单位 em，范围 0–3 */
  paragraphGap?: number
  /** 字间距，单位 px，范围 0–6 */
  letterSpacing?: number
  /** 首行缩进两字（text-indent: 2em） */
  firstLineIndent?: boolean
  /** 微信兼容模式：h2/h3 外层包裹 <section class="ms-hd"> 而非 <h2>/<h3> */
  wechatSectionHeading?: boolean
  /** 链接自动转为文末参考资料 */
  linksToReferences?: boolean
}

/** 排版微调的完整状态快照（独立命名，方便持久化与测试） */
export type FineTuningOverrides = Required<Pick<AcksThemeOverrides,
  'bodyFontSize' | 'lineHeightOverride' | 'paragraphGap' | 'letterSpacing'
  | 'firstLineIndent' | 'wechatSectionHeading' | 'linksToReferences'>>

export const DEFAULT_FINE_TUNING: FineTuningOverrides = {
  bodyFontSize: 16,
  lineHeightOverride: 1.75,
  paragraphGap: 1.1,
  letterSpacing: 0,
  firstLineIndent: false,
  wechatSectionHeading: true,
  linksToReferences: true,
}
// 同名运行时导出（占位）：tests/*.mjs 以 ESM 具名导入该类型名，需实际导出存在
export const AcksThemeOverrides: AcksThemeOverrides = {}

export const QUOTE_STYLE_OPTIONS: Array<{ id: QuoteStyle; label: string }> = [
  { id: 'leftbar', label: '色条引用' },
  { id: 'card', label: '淡底引言' },
  { id: 'box', label: '便签虚线' },
  { id: 'plain', label: '细描边' },
]

// 二级标题样式（参考图 2 的 13 项）。引擎支持 h1Style(center/left)×headingMark(bar/plain/underline/dot/band/pill)，
// 此处映射到引擎可区分的组合；同族细分（粗/细/双线/荧光/编号/胶带/报刊双线）由门面层 data-heading-style + 预览 CSS 区分。
export const HEADING_STYLE_OPTIONS: Array<{
  id: string
  label: string
  h1Style?: H1Style
  headingMark?: HeadingMark
}> = [
  { id: 'hs-1', label: '左侧色条', h1Style: 'left', headingMark: 'bar' },
  { id: 'hs-2', label: '卡片底板', h1Style: 'center', headingMark: 'band' },
  { id: 'hs-3', label: '下划线', h1Style: 'left', headingMark: 'underline' },
  { id: 'hs-4', label: '粗色下划线', h1Style: 'left', headingMark: 'underline' },
  { id: 'hs-5', label: '双线居中', h1Style: 'center', headingMark: 'underline' },
  { id: 'hs-6', label: '居中细线', h1Style: 'center', headingMark: 'underline' },
  { id: 'hs-7', label: '胶囊填充', h1Style: 'center', headingMark: 'pill' },
  { id: 'hs-8', label: '色块标题', h1Style: 'left', headingMark: 'band' },
  { id: 'hs-9', label: '荧光笔', h1Style: 'left', headingMark: 'plain' },
  { id: 'hs-10', label: '编号章节', h1Style: 'left', headingMark: 'plain' },
  { id: 'hs-11', label: '圆点前缀', h1Style: 'left', headingMark: 'dot' },
  { id: 'hs-12', label: '胶带纸片', h1Style: 'center', headingMark: 'band' },
  { id: 'hs-13', label: '报刊双线', h1Style: 'center', headingMark: 'underline' },
]

export const EMPHASIS_OPTIONS: Array<{ id: 'body' | 'accent'; label: string }> = [
  { id: 'body', label: '正文色' },
  { id: 'accent', label: '强调色' },
]

export const HIGHLIGHT_OPTIONS: Array<{ id: string; label: string; markBg: string }> = [
  { id: 'hl-off', label: '不启用', markBg: 'transparent' },
  { id: 'hl-lemon', label: '柠檬黄', markBg: '#fff3a3' },
  { id: 'hl-mint', label: '薄荷绿', markBg: '#b8f0d2' },
  { id: 'hl-peach', label: '蜜桃粉', markBg: '#ffd2d2' },
  { id: 'hl-sky', label: '天空蓝', markBg: '#bfe3ff' },
]

export const DIVIDER_STYLE_OPTIONS: Array<{ id: DividerStyle; label: string }> = [
  { id: 'solid', label: '细实线' },
  { id: 'dashed', label: '虚线' },
  { id: 'ornament', label: '花纹' },
]

export const CODE_BLOCK_OPTIONS: Array<{
  id: 'light' | 'dark'
  codeBlockBg: string
  codeBlockText: string
}> = [
  { id: 'light', codeBlockBg: '#f3f4f6', codeBlockText: '#1f2328' },
  { id: 'dark', codeBlockBg: '#21262d', codeBlockText: '#e6edf3' },
]

export const RADIUS_OPTIONS: number[] = [0, 2, 4, 6, 8, 12, 16]

/** 主题色色板（14 色） */
export const THEME_COLOR_PALETTE: string[] = [
  '#e5443d',
  '#f4733a',
  '#f7b500',
  '#2f9e44',
  '#12a89d',
  '#2273b7',
  '#1c7ed6',
  '#4c6ef5',
  '#7048e8',
  '#9c36b5',
  '#d6336c',
  '#ad3a3a',
  '#495057',
  '#1f2937',
]

export const BG_MODE_OPTIONS: Array<{ id: 'light' | 'paper' | 'dark'; bg: string }> = [
  { id: 'light', bg: '#ffffff' },
  { id: 'paper', bg: '#f6f1e7' },
  { id: 'dark', bg: '#1d2129' },
]

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function chance(p: number): boolean {
  return Math.random() < p
}

/** 随机主题覆盖：所有字段只产出合法域内的值 */
export function randomOverrides(): AcksThemeOverrides {
  const o: AcksThemeOverrides = {
    accent: pick(THEME_COLOR_PALETTE),
    bg: pick(BG_MODE_OPTIONS).bg,
  }
  if (chance(0.6)) o.emphasis = pick(EMPHASIS_OPTIONS).id
  if (chance(0.6)) o.markBg = pick(HIGHLIGHT_OPTIONS.filter((h) => /^#[0-9a-fA-F]{6}$/.test(h.markBg))).markBg
  if (chance(0.8)) {
    o.quoteStyle = pick(QUOTE_STYLE_OPTIONS).id
    o.h1Style = pick(HEADING_STYLE_OPTIONS.filter((h) => h.h1Style)).h1Style
    o.headingMark = pick(HEADING_STYLE_OPTIONS.filter((h) => h.headingMark)).headingMark
    o.dividerStyle = pick(DIVIDER_STYLE_OPTIONS).id
  }
  if (chance(0.6)) o.radius = pick(RADIUS_OPTIONS)
  if (chance(0.5)) {
    const cb = pick(CODE_BLOCK_OPTIONS)
    o.codeBlockBg = cb.codeBlockBg
    o.codeBlockText = cb.codeBlockText
  }
  return o
}

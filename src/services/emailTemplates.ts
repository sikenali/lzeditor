/**
 * 邮件模式（#email-mode）的数据源：邮件布局预设 + 常用模板（排版风格）。
 *
 * 刻意不 import emailmd（MJML 编译体较大）——它只放纯数据，由懒加载的
 * EmailPreview 面板按需引入，布局×模板 → render 选项的映射在 EmailPreview 里。
 *
 * 模板 = 排版风格（邮件md 主题覆盖）：选中后套在「当前编辑器正文」上渲染，
 * 不往编辑器注入任何 mock 假数据。
 */

export type EmailLayoutId = 'default' | 'narrow' | 'wide' | 'dark' | 'auto'

export interface EmailLayout {
  id: EmailLayoutId
  label: string
  desc?: string
}

/**
 * 邮件布局预设（无模板时的基底）：
 * - default：浅色默认（600px）
 * - narrow / wide：调整内容列宽（contentWidth）
 * - dark：固定深色
 * - auto：跟随阅读器暗色（自动深色模式）
 */
export const EMAIL_LAYOUTS: EmailLayout[] = [
  { id: 'default', label: '默认（浅色 · 600px）', desc: '标准浅色邮件版式' },
  { id: 'narrow', label: '窄版（480px）', desc: '更紧凑的内容列宽' },
  { id: 'wide', label: '宽版（720px）', desc: '更宽的内容列宽' },
  { id: 'dark', label: '深色版式', desc: '固定深色邮件' },
  { id: 'auto', label: '自动深色', desc: '跟随阅读器暗色模式' },
]

export interface EmailTemplate {
  id: string
  label: string
  /** 下拉里的副标题说明 */
  desc?: string
  /** 深色基底（false/缺省 = 浅色基底）。决定套用的 base 调色板。 */
  dark?: boolean
  /**
   * 主题覆盖（camelCase，对应 emailmd Theme 字段：brandColor / buttonColor /
   * fontFamily / contentWidth / borderRadius / backgroundColor …）。
   * 渲染时叠加在 dark ? darkTheme : lightTheme 之上，作用于当前正文。
   */
  theme: Record<string, string | string[]>
}

/**
 * 常用模板（排版风格）。选中 = 把该风格套到当前编辑器正文上重新渲染邮件预览，
 * 正文内容原样保留，不注入示例/假数据。
 */
export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: 'fresh',
    label: '清新绿',
    desc: '浅色 · 绿色强调（欢迎/通知）',
    theme: {
      brandColor: '#059669',
      buttonColor: '#059669',
      buttonTextColor: '#FFFFFF',
      cardColor: '#ECFDF5',
      borderRadius: '8px',
    },
  },
  {
    id: 'indigo',
    label: '靛紫',
    desc: '浅色 · 紫色强调（安全/重置）',
    theme: {
      brandColor: '#6366F1',
      buttonColor: '#6366F1',
      buttonTextColor: '#FFFFFF',
      cardColor: '#F4F4F5',
      borderRadius: '8px',
    },
  },
  {
    id: 'warm-serif',
    label: '暖橙衬线',
    desc: '暖米底 · 衬线 · 橙强调（订单/生活）',
    theme: {
      brandColor: '#C2410C',
      buttonColor: '#C2410C',
      buttonTextColor: '#FFFFFF',
      backgroundColor: '#F1EBE1',
      contentColor: '#FFFFFF',
      cardColor: '#FAF6EF',
      dividerColor: '#EDE5D8',
      fontFamily: "Georgia, 'Times New Roman', serif",
      borderRadius: '12px',
    },
  },
  {
    id: 'violet',
    label: '商务紫',
    desc: '浅色 · 紫色（账单/发票）',
    theme: {
      brandColor: '#7C3AED',
      buttonColor: '#7C3AED',
      buttonTextColor: '#FFFFFF',
      cardColor: '#F7F5FC',
      borderRadius: '8px',
    },
  },
  {
    id: 'geek',
    label: '极客黄',
    desc: '亮黄底 · 等宽 · 0 圆角（月刊/极客风）',
    theme: {
      backgroundColor: '#FFE500',
      contentColor: '#FFE500',
      headingColor: '#0A0A0A',
      bodyColor: '#0A0A0A',
      brandColor: '#0A0A0A',
      buttonColor: '#0A0A0A',
      buttonTextColor: '#FFE500',
      cardColor: '#FFFFFF',
      dividerColor: '#0A0A0A',
      fontFamily: 'ui-monospace, SF Mono, Menlo, Consolas, monospace',
      borderRadius: '0px',
    },
  },
  {
    id: 'dark-violet',
    label: '暗夜紫',
    desc: '深色 · 紫色强调（版本更新）',
    dark: true,
    theme: {
      brandColor: '#A78BFA',
      buttonColor: '#A78BFA',
      buttonTextColor: '#0B0713',
      cardColor: '#1E1E22',
      borderRadius: '10px',
    },
  },
  {
    id: 'indigo-blue',
    label: '靛蓝',
    desc: '浅色 · 蓝紫强调 · 卡片（活动/发布）',
    theme: {
      brandColor: '#4F46E5',
      buttonColor: '#4F46E5',
      buttonTextColor: '#FFFFFF',
      cardColor: '#EEF2FF',
      dividerColor: '#E4E4E7',
      borderRadius: '10px',
    },
  },
  {
    id: 'amber',
    label: '赭黄暖底',
    desc: '暖米底 · 赭黄强调（产品上新）',
    theme: {
      brandColor: '#B45309',
      buttonColor: '#B45309',
      buttonTextColor: '#FFFFFF',
      backgroundColor: '#FAF6F0',
      cardColor: '#FDF1DF',
      dividerColor: '#EFE7DA',
      borderRadius: '10px',
    },
  },
  {
    id: 'dark-blue',
    label: '深蓝夜',
    desc: '深色 · 蓝紫 · 极简（验证/极简）',
    dark: true,
    theme: {
      brandColor: '#8B95F6',
      cardColor: '#232327',
      borderRadius: '10px',
    },
  },
]

export function getEmailTemplate(id: string): EmailTemplate | undefined {
  return EMAIL_TEMPLATES.find(t => t.id === id)
}

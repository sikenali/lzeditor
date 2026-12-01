// 引擎 MD.stabilizeTheme 会对「陈旧 zebra」重校正；覆盖深 bg 时正文落入中灰不可读。
// 在 stabilize 产物上就「最终 bg」再校正 text/emphasis/link，仅调用引擎只读 helper，不改引擎源码。
export function reStabilizeContrast(theme: any): any {
  const MD = (globalThis as any).MD
  if (!MD?.readingColor || !theme || !theme.bg) return theme
  theme.text = MD.readingColor(theme.text, theme.bg)
  theme.emphasis = MD.readingColor(theme.emphasis || theme.accent, theme.bg)
  theme.link = MD.readingColor(theme.link || theme.emphasis, theme.bg)
  return theme
}

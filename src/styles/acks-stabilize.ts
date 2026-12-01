// 引擎 MD.stabilizeTheme 会对「陈旧 zebra」重校正；覆盖深 bg 时正文落入中灰不可读。
// 在 stabilize 产物上就「最终 bg」再校正 text/emphasis/link，仅调用引擎只读 helper，不改引擎源码。
// C1：emphasis 语义模式（'body'|'accent'）必须解析为具体色值，否则引擎 readingColor
//    回退固定 #253044，正文色与强调色不可区分；C2：覆盖深 bg 时 zebra 仍是旧浅色值，
//    用引擎自身 make() 公式 MD.mix(bg, accent, 0.028) 重算（仅当 overrides 真的设了 bg）。
// 只改传入副本，不改共享基主题、不改引擎。
export function normalizeForRender(t: any, overrides: any): any {
  const MD = (globalThis as any).MD
  if (t.emphasis === 'body') t.emphasis = t.text
  else if (t.emphasis === 'accent') t.emphasis = t.accent
  if (overrides?.bg && MD?.mix) t.zebra = MD.mix(t.bg, t.accent, 0.028)
  return t
}

export function reStabilizeContrast(theme: any): any {
  const MD = (globalThis as any).MD
  if (!MD?.readingColor || !theme || !theme.bg) return theme
  theme.text = MD.readingColor(theme.text, theme.bg)
  theme.emphasis = MD.readingColor(theme.emphasis || theme.accent, theme.bg)
  theme.link = MD.readingColor(theme.link || theme.emphasis, theme.bg)
  return theme
}

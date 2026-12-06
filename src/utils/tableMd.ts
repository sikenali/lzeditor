/**
 * Builds a GFM markdown table from a row/col grid.
 *
 * GFM requires a `|---|---|` delimiter row on the second line for the block to
 * be recognised as a table — without it the whole block renders as plain
 * vertical-bar text. So even the "no header" variant emits the delimiter row
 * (GFM then styles the first row as the header; there is no header-less GFM
 * table, but at least it renders as a real table).
 */
export function buildTableMd(rows: number, cols: number, data?: string[][], withHeader = true): string {
  const r = Math.max(1, Math.min(rows, 50))
  const c = Math.max(1, Math.min(cols, 30))
  const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ').trim()
  const pad = (i: number, j: number, fallback = '') => cell(data?.[i]?.[j] ?? fallback)
  const body = (i: number) => `| ${Array.from({ length: c }, (_, j) => pad(i, j)).join(' | ')} |`
  const separator = `| ${Array.from({ length: c }, () => '---').join(' | ')} |`

  if (!withHeader) {
    // 无标题：GFM 没有真正的无表头表格，首行必然被渲染成表头。
    // 为了让「无标题」与「带标题」在视觉上真正区分开，这里写一个空表头行，
    // 让用户填的内容全部落到普通数据行（不再是粗体表头），而带标题版本
    // 首行仍是「表头1…N」。空表头行也保证分隔行存在，否则整块退化成纯竖线文本。
    const blankHeader = `| ${Array.from({ length: c }, () => '').join(' | ')} |`
    return [
      blankHeader,
      separator,
      ...Array.from({ length: r }, (_, i) => body(i)),
    ].join('\n')
  }

  return [
    `| ${Array.from({ length: c }, (_, i) => pad(0, i, `表头${i + 1}`)).join(' | ')} |`,
    separator,
    ...Array.from({ length: r - 1 }, (_, i) => body(i + 1)),
  ].join('\n')
}

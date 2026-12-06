/**
 * 新建文档的默认标题（#150）。
 *
 * 规则：Untitled-N.md 的 N 取「当前打开标签里最小的未占用编号」。
 *  - 依次新建得到 1、2、3、4、5；
 *  - 关闭标签后该编号被回收，新建补回 1；2–5 仍打开 → 下一次是 6；
 *  - 保存后删除、或把 Untitled-1.md 重命名，1 同样会被回收。
 *
 * 只看 open !== false 的标签：关闭的标签不占号（与「关闭后编号回收」一致）。
 * 编号解析失败 / 其它标题不参与计算。
 */
export interface UntitledDocLike {
  title?: string
  open?: boolean
}

const UNTITLED_RE = /^Untitled-(\d+)\.md$/i

/** 下一个可用的 Untitled-N.md 编号（最小未占用正整数）。 */
export function nextUntitledIndex(docs: UntitledDocLike[]): number {
  const used = new Set<number>()
  for (const doc of docs || []) {
    if (doc.open === false) continue
    const m = UNTITLED_RE.exec((doc.title || '').trim())
    if (!m) continue
    const n = Number(m[1])
    if (Number.isInteger(n) && n > 0) used.add(n)
  }
  let n = 1
  while (used.has(n)) n += 1
  return n
}

import { useEditorStore } from '../store/editorStore'
import { getDocMd } from './docSource'

/**
 * 取某文档当前的有效 markdown（#70 未保存判定用）。
 *
 * 优先级与编辑器的实际内容一致：docsMd 里存在该文档键（含被清空成 ''）就以它为准，
 * 其次活跃文档的 mdContent，最后回落到磁盘/本地存档内容。用「键是否存在」而非
 * 真假值判断，避免用户把文档清空后又被旧内容顶回去。
 */
export function effectiveDocMd(id: string): string {
  const s = useEditorStore.getState() as any
  const docsMd = s.docsMd || {}
  if (Object.prototype.hasOwnProperty.call(docsMd, id)) return docsMd[id] ?? ''
  if (s.activeDocId === id && s.mdContent) return s.mdContent
  return getDocMd(id) || ''
}

/** 某文档是否有未保存改动：当前有效 md 与最近一次 Ctrl+S 保存的 md 不一致。 */
export function isDocUnsaved(id: string): boolean {
  const s = useEditorStore.getState() as any
  const saved = s.savedMdByDoc?.[id]
  // 没有基线（例如从未打开过的文档）按已保存处理，避免误弹提示。
  if (saved === undefined) return false
  return effectiveDocMd(id) !== saved
}

/** 所有打开且未保存的文档 id（关闭主窗口前逐个保存用）。 */
export function unsavedOpenDocIds(): string[] {
  const s = useEditorStore.getState() as any
  return (s.docs || [])
    .filter((d: any) => d.open !== false)
    .map((d: any) => d.id)
    .filter(isDocUnsaved)
}

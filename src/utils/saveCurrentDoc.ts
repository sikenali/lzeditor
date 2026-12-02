import { useEditorStore } from '../store/editorStore'
import { mdToHtml } from './mdToHtml'
import { countLineDiff, formatTimeTs } from './historyTimeline'
import { nextVersionId } from './versionId'
import { recordVersion } from '../services/versionApi'
import { toast } from './toast'
import { effectiveDocMd } from './unsaved'

/**
 * Ctrl+S 保存（#70）：把原 App 里的保存逻辑抽成可按文档调用的入口，
 * 关闭未保存文档的防护（保存并关闭）复用它。返回 true 表示已保存，
 * false 表示失败或被取消（另存为对话框取消）——调用方据此决定是否继续关闭。
 */
export async function saveCurrentDoc(docId?: string): Promise<boolean> {
  const es = useEditorStore.getState()
  const id = docId || es.activeDocId
  if (!id) return false
  const md = effectiveDocMd(id)
  const html = (es.activeDocId === id ? es.docHTML : '') || mdToHtml(md)
  // Electron 桌面端：Ctrl+S 真正写磁盘；没有 diskPath 时弹「另存为」。
  // 浏览器/LPK 没有 saveFile，保持原来的历史版本保存行为。
  const api = window.electronAPI
  if (api?.saveFile) {
    const doc = es.docs.find((d: any) => d.id === id) as any
    const res = await api.saveFile({
      path: doc?.diskPath || null,
      text: md,
      suggestedName: doc?.title || 'untitled.md',
    })
    if (!res.ok) {
      if (!res.canceled) toast(`保存文件失败：${res.error || '未知错误'}`, { type: 'error', duration: 4000 })
      return false
    }
    if (res.path && doc && res.path !== doc.diskPath) es.setDocDiskPath(doc.id, res.path)
  }
  const prev = es.versionsByDoc?.[id]?.at(-1)?.md ?? ''
  const changes = countLineDiff(prev, md)
  const serverVersion = await recordVersion(id, md, html, changes)
  const st = useEditorStore.getState()
  if (serverVersion) {
    st.addVersion(id, serverVersion)
  } else {
    const { date, time } = formatTimeTs(Date.now())
    st.addVersion(id, { id: nextVersionId(), md, html, ts: Date.now(), date, time, desc: 'ctrl+s 保存', changes, source: 'local' })
  }
  st.setLastEditTime(Date.now())
  // 记下这次保存的 md 作为「已保存基线」，未保存判定据此比较（#70）。
  st.setSavedMd(id, md)
  toast('已保存', { type: 'success', duration: 1500 })
  return true
}

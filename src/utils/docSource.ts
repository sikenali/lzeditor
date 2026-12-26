import { DEFAULT_CONTENT, README_CONTENT } from '../components/editor/constants'
import { silentError } from './silentError'
import { htmlToMarkdown } from './htmlToMd'
import { safeSetItem } from './safeStorage'

export const BUILTIN_DOCS: Record<string, string> = {}

function readLocalDoc(id: string): { md?: string; html?: string } | null {
  try {
    const s = localStorage.getItem(`lzeditor-doc-${id}`)
    return s ? (JSON.parse(s) as { md?: string; html?: string }) : null
  } catch {
    return null
  }
}

/**
 * 落盘正文。除 readme 外只存 md：html 可由 md 按需重算（mdToHtml），正文里
 * 双份 md+html 会把 localStorage 配额撑爆——与历史版本同因（见 versionPersistence）。
 *
 * readme 保留 html：htmlToMarkdown 往返会破坏居中段落/原始 HTML（见 getDocMd），
 * 存一份作为 md 缺失时的兜底；它只有一篇，不影响配额。
 *
 * 返回是否写入成功（配额不足时给出一次可见提示，见 safeSetItem）。
 */
export function saveDocBody(id: string, md: string, html?: string): boolean {
  const body =
    id === 'readme'
      ? { md, html: html ?? '', savedAt: Date.now() }
      : { md, savedAt: Date.now() }
  return safeSetItem(`lzeditor-doc-${id}`, JSON.stringify(body))
}

/**
 * 取一篇文档的 Markdown。
 * 本地有用户改动过的版本就返回本地版本（内置手册也是文档，改了就得留住），
 * 否则回落到内置内容。还原出厂内容走 resetDocContent。
 *
 * readme 是特例：它的富文本加载走 HTML（见 getDocHtml），因为 htmlToMarkdown
 * 往返会破坏里面的居中段落和原始 HTML。所以 readme 的 markdown 只是按需派生，
 * 供代码模式、导出、侧边预览这类只能吃 markdown 的地方使用。
 */
export function getDocMd(id: string): string {
  if (id === 'readme') {
    // 一旦落过盘（用户改过或清空过），就以本地正文为准：空内容不能又被
    // 默认 README 复活，否则用户无法真正清空这篇继承文档。
    const local = readLocalDoc(id)
    if (local) return local.md || (local.html ? htmlToMarkdown(local.html) : '') || ''
    return README_CONTENT
  }
  if (id === 'welcome') return DEFAULT_CONTENT
  const local = readLocalDoc(id)
  if (local?.md) return local.md
  return BUILTIN_DOCS[id] || ''
}

export function getDocHtml(id: string): string {
  const local = readLocalDoc(id)
  if (local?.html) return local.html
  if (id === 'readme' || id === 'welcome') return ''
  try {
    const old = localStorage.getItem('lzeditor-doc')
    if (old) {
      const d = JSON.parse(old)
      if (d.html) return d.html
    }
  } catch (e) { silentError('读取文档覆盖内容失败', e) }
  return ''
}

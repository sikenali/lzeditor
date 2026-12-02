import React, { useState } from 'react'
import { useEditorStore } from '../../store/editorStore'
import { useSettingsStore } from '../../store/settingsStore'
import { ConfirmCloseModal } from '../ui/ConfirmCloseModal'
import { isDocUnsaved } from '../../utils/unsaved'
import { saveCurrentDoc } from '../../utils/saveCurrentDoc'

export const DocumentMetaBar: React.FC = () => {
  const docs = useEditorStore((s: any) => s.docs)
  const activeDocId = useEditorStore((s: any) => s.activeDocId)
  const showWelcome = useEditorStore((s: any) => s.showWelcome)
  const switchDoc = useEditorStore((s: any) => s.switchDoc)
  const closeDoc = useEditorStore((s: any) => s.closeDoc)
  const renameDoc = useEditorStore((s: any) => s.renameDoc)
  const enableTabs = useSettingsStore((s) => s.enableTabs !== false)
  const [hoveredTab, setHoveredTab] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  // 有未保存改动时点关闭：先记下待关闭的文档，弹保存确认（#70）。
  const [pendingClose, setPendingClose] = useState<string | null>(null)

  const userDocs = docs.filter((doc: any) => !doc.system && doc.open !== false)
  const hasDoc = !!activeDocId && userDocs.length > 0

  if (!enableTabs || showWelcome || !hasDoc) return null

  const beginRename = (doc: { id: string; title: string }) => {
    setEditingId(doc.id)
    setDraftTitle(doc.title)
  }

  const commitRename = () => {
    if (!editingId) return
    renameDoc(editingId, draftTitle)
    setEditingId(null)
  }

  return (
    <div className="document-meta-bar">
      {/* Tab bar */}
      <div className="meta-tabs">
        {userDocs.map((doc: { id: string; title: string }) => {
          const isActive = doc.id === activeDocId
          const isHovered = hoveredTab === doc.id
          const isEditing = editingId === doc.id
          return (
            <div
              key={doc.id}
              className={`meta-tab ${isActive ? 'active' : ''} ${isHovered ? 'hovered' : ''}`}
              onClick={() => { if (!isEditing) switchDoc(doc.id) }}
              onMouseEnter={() => setHoveredTab(doc.id)}
              onMouseLeave={() => setHoveredTab(null)}
            >
              <span className="remix ri-file-text-line meta-tab-icon"></span>
              {isEditing ? (
                <input
                  className="meta-tab-rename-input"
                  value={draftTitle}
                  autoFocus
                  onClick={e => e.stopPropagation()}
                  onChange={e => setDraftTitle(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={e => {
                    if (e.key === 'Enter') { e.preventDefault(); commitRename() }
                    else if (e.key === 'Escape') { e.preventDefault(); setEditingId(null) }
                  }}
                />
              ) : (
                <span
                  className="meta-tab-title"
                  title={`${doc.title}（双击重命名）`}
                  onDoubleClick={e => { e.stopPropagation(); beginRename(doc) }}
                >
                  {doc.title}
                </span>
              )}
              <button
                className="meta-tab-close"
                onClick={(e) => {
                  e.stopPropagation()
                  if (isDocUnsaved(doc.id)) setPendingClose(doc.id)
                  else closeDoc(doc.id)
                }}
                title="关闭文档"
                aria-label="关闭文档"
              >
                <span className="remix ri-close-line"></span>
              </button>
            </div>
          )
        })}
      </div>
      <ConfirmCloseModal
        open={pendingClose != null}
        onSaveAndClose={async () => {
          const id = pendingClose
          if (!id) return
          const ok = await saveCurrentDoc(id)
          if (ok) closeDoc(id)
          setPendingClose(null)
        }}
        onCancel={() => setPendingClose(null)}
      />
    </div>
  )
}

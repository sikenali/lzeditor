import React, { useState } from 'react'
import { useEditorStore } from '../../store/editorStore'
import { UiModal, UiButton } from '../ui'

interface DocNode {
  id: string
  title: string
  path: string
  libraryId?: string
  children?: DocNode[]
  gitPath?: string
  isFromGit?: boolean
  isDoc?: boolean
  system?: boolean
  /** 出厂标记（兼容旧数据）：readme 现已作为普通继承文档持久化，可删除/修改。 */
  builtin?: boolean
}

function buildTree(docs: any[]): DocNode[] {
  const root: Record<string, DocNode> = {}
  const result: DocNode[] = []
  for (const doc of docs) {
    const parts = (doc.path || '').split('/').filter(Boolean)
    let currentArr = result
    let currentKey = ''
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      const key = i === 0 ? part : `${currentKey}/${part}`
      let node = root[key]
      if (!node) {
        node = {
          id: `folder-${key.replace(/\//g, '-')}`,
          title: part,
          path: parts.slice(0, i + 1).join('/'),
          libraryId: doc.libraryId,
          children: [],
        }
        root[key] = node
        currentArr.push(node)
      }
      currentKey = key
      currentArr = node.children!
    }
    const docNode: DocNode = {
      id: doc.id, title: doc.title, path: doc.path,
      libraryId: doc.libraryId, gitPath: doc.gitPath, isFromGit: doc.isFromGit,
      isDoc: true, system: doc.system, builtin: doc.builtin,
    }
    currentArr.push(docNode)
  }
  return result
}

export const LibraryTree: React.FC<{
  nodes: DocNode[]
  expandedFolders: Record<string, boolean>
  onToggleFolder: (id: string) => void
  onSelectDoc?: (id: string) => void
  renameTargetKey?: string | null
  onRenameFolder?: (node: DocNode) => void
  onRenameCommit?: (key: string, newName: string) => void
  renameableTitles?: string[]
  searchActive?: boolean
  activeLibraryId?: string
  onFocusLibrary?: (id: string) => void
  onDeleteLibrary?: (id: string, deleteDocs?: boolean) => void
}> = ({ nodes, expandedFolders, onToggleFolder, onSelectDoc, renameTargetKey, onRenameFolder, onRenameCommit, renameableTitles, searchActive, activeLibraryId, onFocusLibrary, onDeleteLibrary }) => {
  const activeDocId = useEditorStore((s) => s.activeDocId)
  const renameDoc = useEditorStore((s) => s.renameDoc)
  const [renamingDocId, setRenamingDocId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; title: string } | null>(null)
  const [confirmDeleteLibrary, setConfirmDeleteLibrary] = useState<{ id: string; title: string } | null>(null)
  const [deleteLibDocs, setDeleteLibDocs] = useState(false)

  const renderNode = (node: DocNode, depth: number): React.ReactNode => {
    // 不能只靠 id 前缀判断：内置文档（readme）的 id 不是 doc- 开头，
    // 会被误判成文件夹而点开就没了。
    const isFolder = !(node.isDoc || node.id.startsWith('doc-'))
    const hasChildren = isFolder && node.children && node.children.length > 0
    const isExpanded = expandedFolders[node.id]
    // 之前写成 node.id === docs.find(d => d.id === node.id)?.id，右边永远等于 node.id，
    // 于是每个文档都亮成"当前打开"，用户在树里根本看不出自己看的是哪篇。
    const isActive = !isFolder && node.id === activeDocId

    if (isFolder) {
      // 文件夹条目镜像文档条目的 div 结构——里面要嵌重命名按钮，
      // button 里不能再套 button
      const isRenaming = renameTargetKey === node.id
      const isLibrary = depth === 0 && !!node.libraryId
      const isActiveLibrary = isLibrary && node.libraryId === activeLibraryId
      const canRename = !!onRenameFolder && !!renameableTitles?.includes(node.title)
      const canDeleteLibrary = isLibrary && node.title !== 'Default' && !!onDeleteLibrary
      return (
        <div key={node.id}>
          <div
            className={`library-tree-item${isExpanded ? ' expanded' : ''}${isActiveLibrary ? ' active' : ''}`}
            style={{ paddingLeft: `${depth * 16 + 12}px` }}
            onClick={() => {
              onToggleFolder(node.id)
              if (isLibrary && node.libraryId) onFocusLibrary?.(node.libraryId)
            }}
          >
            <span className={`remix ${isExpanded ? 'ri-arrow-down-s-line' : 'ri-arrow-right-s-line'} tree-arrow`}></span>
            <span className={`remix ${isExpanded ? 'ri-folder-open-fill' : 'ri-folder-fill'} tree-icon`}></span>
            {isRenaming ? (
              <input
                className="library-folder-rename-input"
                defaultValue={node.title}
                autoFocus
                onClick={(e) => e.stopPropagation()}
                onBlur={(e) => {
                  const name = e.target.value.trim()
                  onRenameCommit?.(node.id, name || node.title)
                }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
              />
            ) : (
              <>
                <span className="tree-label">{node.title}</span>
                {/* 文档库/文件夹操作组：hover 才显示；默认库不允许删除 */}
                {(canRename || canDeleteLibrary) && (
                  <span className="tree-actions">
                    {canDeleteLibrary && (
                      <button
                        type="button"
                        className="tree-delete-btn"
                        title="删除文档库"
                        onClick={(e) => { e.stopPropagation(); setDeleteLibDocs(false); setConfirmDeleteLibrary({ id: node.libraryId!, title: node.title }) }}
                      >
                        <span className="remix ri-delete-bin-line"></span>
                      </button>
                    )}
                    {canRename && (
                      <button
                        type="button"
                        className="tree-rename-btn"
                        title="重命名"
                        onClick={(e) => { e.stopPropagation(); onRenameFolder!(node) }}
                      >
                        <span className="remix ri-edit-line"></span>
                      </button>
                    )}
                  </span>
                )}
              </>
            )}
          </div>
          {isExpanded && hasChildren && (
            <div className="tree-children">{node.children!.map(c => renderNode(c, depth + 1))}</div>
          )}
        </div>
      )
    }
    const isRenamingDoc = renamingDocId === node.id
    return (
      <div
        key={node.id}
        className={`library-tree-item doc-item${isActive ? ' active' : ''}`}
        style={{ paddingLeft: `${depth * 16 + 28}px` }}
        onClick={() => onSelectDoc?.(node.id)}
      >
        <span className="tree-dot"></span>
        <span className={`remix ${node.isFromGit ? 'ri-git-repository-line' : 'ri-file-text-line'} tree-icon`}></span>
        {isRenamingDoc ? (
          <input
            className="library-folder-rename-input"
            defaultValue={node.title}
            autoFocus
            onClick={(e) => e.stopPropagation()}
            onBlur={(e) => {
              const name = e.target.value.trim()
              renameDoc(node.id, name || node.title)
              setRenamingDocId(null)
            }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          />
        ) : (
          <>
            <span className="tree-label">{node.title}</span>
            {/* 操作组：hover 才显示（侧栏与弹框共用此组件，改名/删除经 store 自动同步） */}
            <span className="tree-actions">
              <button
                type="button"
                className="tree-delete-btn"
                aria-label="删除文档"
                onClick={(e) => { e.stopPropagation(); setConfirmDelete({ id: node.id, title: node.title }) }}
              >
                <span className="remix ri-delete-bin-line"></span>
              </button>
              <button
                type="button"
                className="tree-rename-btn"
                aria-label="重命名文档"
                onClick={(e) => { e.stopPropagation(); setRenamingDocId(node.id) }}
              >
                <span className="remix ri-edit-line"></span>
              </button>
            </span>
            {node.isFromGit && <span className="tree-git-badge">git</span>}
          </>
        )}
      </div>
    )
  }

  if (searchActive && nodes.length === 0) {
    return (
      <div className="library-empty-state compact">
        <span className="remix ri-file-text-line library-empty-icon"></span>
        <div className="library-empty-title">暂无搜索结果</div>
      </div>
    )
  }

  if (!searchActive && nodes.length === 0) {
    return (
      <div className="library-empty-state compact">
        <span className="remix ri-file-text-line library-empty-icon"></span>
        <div className="library-empty-title">暂无文档</div>
      </div>
    )
  }

  return (
    <>
      {nodes.map(n => renderNode(n, 0))}
      <UiModal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="删除文档"
        subtitle="删除后不可恢复"
        icon="ri-delete-bin-line"
        width={480}
        footer={
          <div className="confirm-actions">
            <UiButton variant="outline" size="sm" onClick={() => setConfirmDelete(null)}>取消</UiButton>
            <UiButton
              variant="primary"
              size="sm"
              onClick={() => {
                if (confirmDelete) useEditorStore.getState().deleteDoc(confirmDelete.id)
                setConfirmDelete(null)
              }}
            >
              确认删除
            </UiButton>
          </div>
        }
      >
        <p className="confirm-text">确定删除「{confirmDelete?.title}」？</p>
      </UiModal>
      <UiModal
        open={!!confirmDeleteLibrary}
        onClose={() => setConfirmDeleteLibrary(null)}
        title="删除文档库"
        subtitle="库内文档会移到 Default 文档库"
        icon="ri-folder-reduce-line"
        width={480}
        footer={
          <div className="confirm-actions">
            <UiButton variant="outline" size="sm" onClick={() => setConfirmDeleteLibrary(null)}>取消</UiButton>
            <UiButton
              variant="primary"
              size="sm"
              onClick={() => {
                if (confirmDeleteLibrary) onDeleteLibrary?.(confirmDeleteLibrary.id, deleteLibDocs)
                setConfirmDeleteLibrary(null)
              }}
            >
              确认删除
            </UiButton>
          </div>
        }
      >
        <p className="confirm-text">确定删除文档库「{confirmDeleteLibrary?.title}」？</p>
        <label className="confirm-checkbox">
          <input
            type="checkbox"
            checked={deleteLibDocs}
            onChange={(e) => setDeleteLibDocs(e.target.checked)}
          />
          <span>同时删除该库下的 md 文件</span>
        </label>
      </UiModal>
    </>
  )
}

export { buildTree }
export type { DocNode }

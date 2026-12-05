import { create } from 'zustand'
import type { EditorStoreState, DocVersion } from '../shared/types'
import { DEFAULT_DOC_TITLE } from '../components/editor/constants'
import { getDocMd } from '../utils/docSource'
import { getEditorFacade } from '../components/editor/facade/registry'
import { lineColFromSource } from '../utils/textStats'
import { nextUntitledIndex } from '../utils/untitledName'
import { persistCatalog, restoreSession, markBuiltinDeleted, clearBuiltinDeleted, type CatalogEntry } from '../utils/docCatalog'
import { loadVersions, saveVersions } from '../utils/versionPersistence'

const MAX_VERSIONS = 10

/** Load persisted layout state from localStorage. */
function loadLayoutState(): { showOutline: boolean; showPreview: boolean; showLibrary: boolean; statusbarCollapsed: boolean } {
  try {
    const raw = localStorage.getItem('lzeditor-layout')
    if (raw) {
      const parsed = JSON.parse(raw)
      return {
        showOutline: typeof parsed.showOutline === 'boolean' ? parsed.showOutline : false,
        // 未显式保存过预览开关时，按默认「分屏显示预览」处理（优化 #57）。
        showPreview: typeof parsed.showPreview === 'boolean' ? parsed.showPreview : true,
        showLibrary: typeof parsed.showLibrary === 'boolean' ? parsed.showLibrary : false,
        statusbarCollapsed: typeof parsed.statusbarCollapsed === 'boolean' ? parsed.statusbarCollapsed : false,
      }
    }
  } catch {}
  // 首次运行没有布局记录：默认显示右侧预览（优化 #57）。显式开关由 lzeditor-layout 记录，
  // 设置页旧的「记住预览状态」previewModeEnabled 已不再参与（默认 false 会误判为关）。
  return { showOutline: false, showPreview: true, showLibrary: false, statusbarCollapsed: false }
}

function saveLayoutState(partial: Partial<ReturnType<typeof loadLayoutState>>): void {
  try { localStorage.setItem('lzeditor-layout', JSON.stringify({ ...loadLayoutState(), ...partial })) } catch {}
}

const initialLayout = loadLayoutState()

// 欢迎页标记放在 sessionStorage：只在「首次打开」时出现，同一会话内刷新不会重复弹窗。
const WELCOME_SEEN_KEY = 'lzeditor-welcome-seen'
let welcomeSeen = false
try { welcomeSeen = sessionStorage.getItem(WELCOME_SEEN_KEY) === '1' } catch {}

// 任何「用户主动新建/切换文档」都意味着欢迎页该让位
let silentSwitchDoc = false
export function switchDocSilently(fn: () => void): void {
  silentSwitchDoc = true
  try { fn() } finally { silentSwitchDoc = false }
}

function markWelcomeSeen(set: (partial: any) => void): void {
  set({ showWelcome: false })
  try { sessionStorage.setItem(WELCOME_SEEN_KEY, '1') } catch {}
}

/**
 * 出厂文档列表。全部打 builtin 标记，让 persistCatalog 能整批丢掉。
 *
 * readme 故意不带 system——LibraryTree 靠 `node.system || node.id === 'readme'`
 * 给 readme 显示「还原出厂内容」，DocumentMetaBar / LibraryPanel 也把
 * `!system` 当用户文档计数。别在这里替它补上 system。
 */
const DEFAULT_DOCS: Array<CatalogEntry> = ([
  { id: 'readme',                   title: 'README.md',            path: 'Default',         libraryId: 'default' },
] as Array<CatalogEntry>).map(d => ({ ...d, builtin: true }))

/** 启动时从 localStorage 恢复文档库；没有存档就回落到出厂列表。 */
const restored = restoreSession(DEFAULT_DOCS)

// 已保存基线（#70）：启动时对恢复的当前文档记一条基线，首次打开视作已保存。
const initialSavedMd: Record<string, string> = {}
try {
  const restoredActive = restored.activeDocId
  if (restoredActive) initialSavedMd[restoredActive] = getDocMd(restoredActive) || ''
} catch { /* 读取失败按无基线处理 */ }

/**
 * 把当前目录写回 localStorage。
 *
 * 只在会改目录的动作里调用：createDoc / closeDoc / createLibrary / renameLibrary。
 * switchDoc 不加——它会覆盖 activeDocId 的持久化，而「记住上次打开的文档」
 * 由 switchDoc 里已有的 lzeditor-last-doc 负责，两层记录会互相打架。
 */
function saveCatalog(): void {
  const s = useEditorStore.getState() as any
  persistCatalog({
    docs: (s.docs || []).map((d: any) => ({
      id: d.id,
      title: d.title,
      path: d.path || '',
      libraryId: d.libraryId,
      diskPath: d.diskPath,
      system: d.system,
      builtin: d.builtin,
      open: d.open,
    })),
    docLibraries: s.docLibraries as Array<{ id: string; name: string }>,
    nextUntitledIdx: s.nextUntitledIdx,
    activeDocId: s.activeDocId || 'readme',
  })
}

export const useEditorStore = create<EditorStoreState>((set: any, get: any) => ({
  docTitle: DEFAULT_DOC_TITLE,
  docPath: '',
  docHTML: '',
  wordCount: 0,
  charCount: 0,
  cursorPosition: { line: 1, column: 1 },
  isPreview: false,
  syncStatus: 'synced',
  openPanel: 'none',
  insertPanel: 'none' as const,
  panelOpen: false,
  showOutline: initialLayout.showOutline,
  showPreview: initialLayout.showPreview,
  showLibrary: initialLayout.showLibrary,
  showRightPanel: false,
  statusbarCollapsed: initialLayout.statusbarCollapsed,
  showSearch: false,
  /** 打开查找面板时要聚焦哪个输入框：Mod+F 聚焦查找，Mod+Shift+H 聚焦替换。 */
  searchFocus: 'query' as 'query' | 'replace',
  codeMode: false,
  codeModeCursor: 0,
  appMode: 'edit' as const,
  docLibraries: restored.docLibraries,
  activeLibraryId: 'default',
  previewMode: 'render' as 'render' | 'code',
  previewWidth: 400,
  mdContent: '',
  readLayout: 'normal' as const,
  readFontSize: 24,
  activeTocId: '' as string,
  editorRef: null,
  editorContentRef: null,
  versionsByDoc: {} as Record<string, DocVersion[]>,
  lastEditTime: Date.now(),
  showWelcome: !welcomeSeen,

  // ── Multi-tab ──
  docs: restored.docs as Array<{ id: string; title: string; path: string; libraryId?: string; diskPath?: string; system?: boolean; builtin?: boolean; open?: boolean }>,
  activeDocId: restored.activeDocId as string | null,
  docsMd: {} as Record<string, string>,
  savedMdByDoc: initialSavedMd,
  nextUntitledIdx: restored.nextUntitledIdx,

  setTitle: (title: string) => set({ docTitle: title }),
  setWordCount: (count: number) => set({ wordCount: count }),
  setCharCount: (count: number) => set({ charCount: count }),
  setCursorPosition: (pos: { line: number; column: number }) => set({ cursorPosition: pos }),
  setDocHTML: (html: string) => set({ docHTML: html }),
  setPreview: (isPreview: boolean) => set({ isPreview }),
  setSyncStatus: (status: 'synced' | 'saving' | 'error') => set({ syncStatus: status }),
  setOpenPanel: (panel: EditorStoreState['openPanel']) => {
    const isOpening = panel !== 'none'
    if (isOpening) {
      const pm = get().editorContentRef
      if (document.activeElement === pm) {
        try { pm.blur() } catch {}
      }
    }
    set({ openPanel: panel, panelOpen: isOpening })
  },
  setInsertPanel: (panel: EditorStoreState['insertPanel']) => {
    if (panel !== 'none') {
      const pm = get().editorContentRef
      if (document.activeElement === pm) {
        try { pm.blur() } catch {}
      }
    }
    set({ insertPanel: panel, panelOpen: panel !== 'none' })
  },
  setShowOutline: (showOutline: boolean) => {
    set({ showOutline })
    saveLayoutState({ showOutline })
  },
  setShowPreview: (showPreview: boolean) => {
    set({ showPreview })
    saveLayoutState({ showPreview })
  },
  setShowSearch: (showSearch: boolean) => set({ showSearch }),
  setSearchFocus: (searchFocus: 'query' | 'replace') => set({ searchFocus }),
  setShowRightPanel: (showRightPanel: boolean) => set({ showRightPanel }),
  setShowLibrary: (showLibrary: boolean) => {
    set({ showLibrary })
    saveLayoutState({ showLibrary })
  },
  setStatusbarCollapsed: (statusbarCollapsed: boolean) => {
    set({ statusbarCollapsed })
    saveLayoutState({ statusbarCollapsed })
  },
  setCodeMode: (codeMode: boolean) => set({ codeMode }),
  setAppMode: (appMode: 'edit' | 'code' | 'style' | 'history' | 'read' | 'slide') => {
    // 切换编辑器模式（Milkdown ↔ CM6）前，把当前活跃 facade 的保真文本同步
    // 回 docsMd：markdownUpdated 是 200ms 防抖，末次编辑可能还没流出，
    // getText() 同步序列化兜底，保证切换不丢内容（fidelity）。
    if (appMode !== get().appMode) {
      const current = getEditorFacade()?.getText()
      const docId = get().activeDocId
      if (current !== undefined && docId) {
        get().updateDoc({ md: current, docsMd: { [docId]: current } })
      }
      // 编辑/代码模式互切：切换瞬间从活跃 facade 读真实光标行列（getSelection
      // 在 CM6 是源码偏移、在 Milkdown 经 posToSourceOffset 已是源码偏移，两种模式
      // 换算出的行号都正确），覆写 cursorPosition，让目标编辑器挂载时据此恢复焦点
      // 行——此前 Milkdown 的光标跟踪不可靠，cursorPosition 常停在首行，切换不恢复。
      const facade = getEditorFacade()
      const sel = facade?.getSelection()
      if (sel && current !== undefined) {
        const { line, column } = lineColFromSource(current, sel.from)
        set({ cursorPosition: { line, column } })
      }
    }
    set({ appMode })
  },
  createLibrary: (name: string) => {
    const title = (name || '').trim() || `Library ${get().docLibraries.length + 1}`
    const id = `lib-${Date.now()}`
    set((s: any) => ({
      docLibraries: [...s.docLibraries, { id, name: title }],
      activeLibraryId: id,
      showLibrary: true,
    }))
    saveCatalog()
    return id
  },
  deleteLibrary: (id: string, deleteDocs = false) => {
    const s = get()
    // Default 是兜底库，不删；其它库删除时由调用方决定文档移走还是连同删除。
    if (id === 'default') return
    const lib = s.docLibraries.find((l: any) => l.id === id)
    if (!lib) return
    const docLibraries = s.docLibraries.filter((l: any) => l.id !== id)
    const libDocs = s.docs.filter((d: any) => d.libraryId === id)
    const deletedIds = new Set(libDocs.map((d: any) => d.id))
    const docs = deleteDocs
      ? s.docs.filter((d: any) => !deletedIds.has(d.id))
      : s.docs.map((d: any) => {
        if (d.libraryId !== id) return d
        const p = d.path || ''
        const nextPath = p === lib.name ? 'Default'
          : p.startsWith(lib.name + '/') ? 'Default' + p.slice(lib.name.length)
            : 'Default'
        return { ...d, libraryId: 'default', path: nextPath }
      })
    const docsMd = { ...(s.docsMd || {}) }
    for (const docId of deletedIds) {
      delete docsMd[String(docId)]
      try { localStorage.removeItem('lzeditor-doc-' + docId) } catch {}
    }
    let activeDocId = s.activeDocId
    let docTitle = s.docTitle
    let docPath = s.docPath
    if (deleteDocs && deletedIds.has(s.activeDocId)) {
      const next = docs[0] || null
      activeDocId = next?.id ?? null
      docTitle = next?.title ?? ''
      docPath = next?.path ?? ''
      if (activeDocId) getEditorFacade()?.setText(getDocMd(activeDocId) || '')
    }
    set({
      docLibraries,
      docs,
      docsMd,
      activeDocId,
      docTitle,
      docPath,
      activeLibraryId: s.activeLibraryId === id ? 'default' : s.activeLibraryId,
    })
    saveCatalog()
  },
  setActiveLibrary: (id: string) => set({ activeLibraryId: id }),
  renameLibrary: (id: string, name: string) => {
    // 树文件夹名取自 doc.path 首段——库改名必须同步改写该库下所有文档的 path
    const oldName = get().docLibraries.find((lib: any) => lib.id === id)?.name
    set((s: any) => ({
      docLibraries: s.docLibraries.map((lib: any) => lib.id === id ? { ...lib, name } : lib),
      docs: s.docs.map((d: any) => {
        if (d.libraryId !== id || !oldName) return d
        const p = d.path || ''
        if (p === oldName) return { ...d, path: name }
        if (p.startsWith(oldName + '/')) return { ...d, path: name + p.slice(oldName.length) }
        return d
      }),
    }))
    saveCatalog()
  },
  setPreviewMode: (previewMode: 'render' | 'code') => set({ previewMode }),
  togglePreviewMode: () => set((s: any) => ({ previewMode: s.previewMode === 'code' ? 'render' : 'code' })),
  setPreviewWidth: (previewWidth: number) => set({ previewWidth }),
  setMdContent: (mdContent: string) => set({ mdContent }),
  setReadLayout: (readLayout: 'narrow' | 'normal' | 'wide') => set({ readLayout }),
  setActiveTocId: (activeTocId: string) => set({ activeTocId }),
  setReadFontSize: (readFontSize: number) => set({ readFontSize }),
  setEditorRef: (ref: HTMLDivElement | null) => set({ editorRef: ref }),
  setEditorContentRef: (ref: HTMLDivElement | null) => set({ editorContentRef: ref }),
  setLastEditTime: (time: number) => set({ lastEditTime: time }),
  setShowWelcome: (showWelcome: boolean) => {
    if (showWelcome) set({ showWelcome: true })
    else markWelcomeSeen(set)
  },
  addVersion: (docId: string, version: DocVersion) => {
    const byDoc = get().versionsByDoc || {}
    // 未播种时以磁盘为准：回滚/重播后第一次编辑不覆盖既有快照
    const base = byDoc[docId] ?? loadVersions(docId)
    const last = base[base.length - 1]
    // 以 markdown 正文比较：旧编辑器曾长期传 html:''，按 html 去重会丢掉所有后续快照
    if (last && last.md === version.md) return
    const next = [...base, version].slice(-MAX_VERSIONS)
    set({ versionsByDoc: { ...byDoc, [docId]: next } })
    saveVersions(docId, next)
  },
  hydrateVersions: (docId: string) => {
    const byDoc = get().versionsByDoc || {}
    if (byDoc[docId]) return
    set({ versionsByDoc: { ...byDoc, [docId]: loadVersions(docId) } })
  },
  /** 用后端返回的 Ctrl+S 保存历史覆写（后端最新在前，这里转成时间升序并落盘缓存）。 */
  setDocVersions: (docId: string, versions: DocVersion[]) => {
    const byDoc = get().versionsByDoc || {}
    // 与本地缓存合并，而不是整包替换：后端丢数据/被 cap 时不能抹掉本地快照。
    const existing = byDoc[docId] ?? loadVersions(docId)
    const merged = new Map<string, DocVersion>()
    for (const v of [...existing, ...versions]) merged.set(v.id, v)
    const sorted = [...merged.values()].sort((a, b) => a.ts - b.ts).slice(-MAX_VERSIONS)
    set({ versionsByDoc: { ...byDoc, [docId]: sorted } })
    saveVersions(docId, sorted)
  },

  // ── Tab actions ──
  createDoc: (title?: string, path = '', libraryId?: string, diskPath?: string) => {
    const { docs, activeLibraryId, docLibraries } = get()
    const targetLibraryId = libraryId || activeLibraryId || 'default'
    const library = docLibraries.find((lib: any) => lib.id === targetLibraryId) || docLibraries[0]
    // #150：默认标题按当前打开标签里最小的未占用编号生成，关闭/删除/重命名后编号可回收。
    // 不再依赖递增的 nextUntitledIdx（它会记住「曾经用到几」，回收不了空号）。
    const idx = nextUntitledIndex(docs)
    const name = title || `Untitled-${idx}.md`
    const id = String(Date.now())
    const newDoc = { id, title: name, path: path || library?.name || 'Default', libraryId: targetLibraryId, diskPath, open: true }
    set({
      docs: [...docs, newDoc],
      activeDocId: id,
      docTitle: name,
      docPath: newDoc.path,
      activeLibraryId: targetLibraryId,
      lastEditTime: Date.now(),
      nextUntitledIdx: idx + 1,
      // 新建空文档：已保存基线为空，编辑后才算未保存（#70）。
      savedMdByDoc: { ...(get().savedMdByDoc || {}), [id]: '' },
    })
    markWelcomeSeen(set)
    saveCatalog()
    // 新建文档也要记录「最后编辑的文档」，否则重启后自动打开最后文档
    // 只能还原用 switchDoc 打开过的文档，新建的永远打不开。
    try { localStorage.setItem('lzeditor-last-doc', id) } catch {}
    return id
  },
   renameDoc: (id: string, title: string) => {
    const name = (title || '').trim()
    if (!name) return
    const s = get()
    if (!s.docs.some((d: any) => d.id === id)) return
    set({
      // 出厂文档一旦改名就转为普通文档，否则 persistCatalog 会丢掉改名结果，
      // 重启后又回到出厂标题。
      docs: s.docs.map((d: any) => d.id === id ? { ...d, title: name, builtin: false } : d),
      ...(s.activeDocId === id ? { docTitle: name } : {}),
    })
    clearBuiltinDeleted(id)
    saveCatalog()
  },
   setDocDiskPath: (id: string, diskPath: string) => {
    const s = get()
    if (!s.docs.some((d: any) => d.id === id)) return
    set({ docs: s.docs.map((d: any) => d.id === id ? { ...d, diskPath } : d) })
    saveCatalog()
  },
   switchDoc: (id: string) => {
    if (!silentSwitchDoc) markWelcomeSeen(set)
    const s = get()
    const doc = s.docs.find((d: any) => d.id === id)
    if (!doc) return
    if (id === s.activeDocId) {
      set({ docTitle: doc.title, docPath: doc.path || '', activeLibraryId: doc.libraryId || s.activeLibraryId })
      return
    }
    // 切换前把未落盘的编辑写回当前文档。编辑器已在 onChange 里写 docsMd，
    // 这里只兜底 mdContent（代码模式编辑走的是 mdContent）；
    // 不能再读 s.editor?.getHTML() —— 那是旧编辑器的历史内容，会把新编辑覆盖掉。
    if (s.activeDocId && s.mdContent && s.mdContent !== s.docsMd?.[s.activeDocId]) {
      s.updateDoc({ docsMd: { [s.activeDocId]: s.mdContent } })
    }
    // 首次打开该文档时记已保存基线；已有基线（编辑过再切回）不覆盖，保留未保存状态（#70）。
    const savedBaseline = s.savedMdByDoc?.[id] !== undefined
      ? s.savedMdByDoc[id]
      : (s.docsMd?.[id] ?? getDocMd(id))
    set({
      activeDocId: id,
      docTitle: doc.title,
      docPath: doc.path || '',
      activeLibraryId: doc.libraryId || s.activeLibraryId,
      lastEditTime: Date.now(),
      // 重开标签：切到该文档即视为打开
      docs: s.docs.map((d: any) => d.id === id ? { ...d, open: true } : d),
      // 切换后立即清掉上一文档的编辑缓冲，避免预览 / Ctrl+S 在编辑器首次
      // emit 前读到旧内容；目标文档有已存 md 时用它播种。
      mdContent: s.docsMd?.[id] ?? '',
      docHTML: '',
      savedMdByDoc: { ...(s.savedMdByDoc || {}), [id]: savedBaseline },
    })
    try { localStorage.setItem('lzeditor-last-doc', id) } catch {}
  },
   closeDoc: (id: string) => {
    const s = get()
    const { docs, activeDocId } = s
    if (!docs.some((d: any) => d.id === id)) return
    // 关闭 = 收起标签，不删除文档/正文。文档仍留在库，可经库重新打开（switchDoc）。
    const openDocs = docs.filter((d: any) => d.open !== false)
    let nextActiveId = activeDocId
    if (activeDocId === id) {
      // 关的是当前标签：切到另一个打开的标签（原位置附近优先，否则回退第一个打开的）
      const idx = docs.findIndex((d: any) => d.id === id)
      const restOpen = openDocs.filter((d: any) => d.id !== id)
      nextActiveId = restOpen[Math.min(idx, restOpen.length - 1)]?.id ?? null
    }
    const nextDoc = docs.find((d: any) => d.id === nextActiveId)
    set({
      docs: docs.map((d: any) => d.id === id ? { ...d, open: false } : d),
      activeDocId: nextActiveId,
      ...(nextDoc ? { docTitle: nextDoc.title, docPath: nextDoc.path || '', activeLibraryId: nextDoc.libraryId || s.activeLibraryId } : {}),
    })
    // 更新「最后打开的文档」，避免刷新后把已关闭的标签又拉回来。
    // 关的是非当前标签时 nextActiveId 仍是当前标签，这里只重写一次，无害。
    if (nextActiveId) { try { localStorage.setItem('lzeditor-last-doc', nextActiveId) } catch {} }
    else { try { localStorage.removeItem('lzeditor-last-doc') } catch {} }
    saveCatalog()
  },
  resetDocContent: (id: string) => {
    // 清掉本地覆盖，内置文档就自动回到出厂内容
    try { localStorage.removeItem('lzeditor-doc-' + id) } catch {}
    const s = get()
    const next = { ...(s.docsMd || {}) }
    delete next[id]
    const md = getDocMd(id)
    set({ docsMd: next, ...(s.activeDocId === id ? { mdContent: md } : {}), savedMdByDoc: { ...(s.savedMdByDoc || {}), [id]: md } })
    if (s.activeDocId === id) getEditorFacade()?.setText(md)
  },
  deleteDoc: (id: string) => {
    const s = get()
    const { docs, activeDocId } = s
    const target = docs.find((d: any) => d.id === id)
    if (!target) return
    // 出厂文档也允许删除；记一条墓碑，避免下次启动 mergeDocs 又把它加回来。
    if (target.builtin) markBuiltinDeleted(id)
    const remaining = docs.filter((d: any) => d.id !== id)
    const wasActive = activeDocId === id
    const idx = docs.findIndex((d: any) => d.id === id)
    // 删除当前打开的文档 → 切到相邻文档（原位置附近优先，否则第一个）；否则保持当前
    const nextActiveId = wasActive ? (remaining[Math.min(idx, remaining.length - 1)]?.id ?? null) : activeDocId
    const nextDoc = remaining.find((d: any) => d.id === nextActiveId)
    const nextDocsMd = { ...(s.docsMd || {}) }
    delete nextDocsMd[id]
    try { localStorage.removeItem('lzeditor-doc-' + id) } catch {}
    set({
      docs: remaining,
      docsMd: nextDocsMd,
      activeDocId: nextActiveId,
      mdContent: nextActiveId ? (nextDocsMd[nextActiveId] ?? getDocMd(nextActiveId)) : '',
      docHTML: '',
      ...(nextDoc ? { docTitle: nextDoc.title, docPath: nextDoc.path || '', activeLibraryId: nextDoc.libraryId || s.activeLibraryId } : {}),
    })
    // 更新「最后打开的文档」：删的是当前文档时指向新文档，否则保持
    if (nextActiveId) { try { localStorage.setItem('lzeditor-last-doc', nextActiveId) } catch {} }
    else { try { localStorage.removeItem('lzeditor-last-doc') } catch {} }
    saveCatalog()
  },
  setDocsMd: (mds: Record<string, string> | ((prev: Record<string, string>) => Record<string, string>)) => set((s: any) => ({
    docsMd: typeof mds === 'function' ? mds(s.docsMd || {}) : mds,
  })),
  updateDoc: (params: { md?: string; html?: string; docsMd?: Record<string, string> }) => set((s: any) => {
    const next: Record<string, any> = {}
    if (params.md !== undefined) next.mdContent = params.md
    if (params.html !== undefined) next.docHTML = params.html
    // docsMd 是逐文档合并：整体替换会丢掉其它文档已编辑的内容
    if (params.docsMd !== undefined) next.docsMd = { ...(s.docsMd || {}), ...params.docsMd }
    return next
  }),
  // 记录某文档最近一次 Ctrl+S 保存的 md 作为未保存判定基线（#70）。
  setSavedMd: (docId: string, md: string) => set((s: any) => ({
    savedMdByDoc: { ...(s.savedMdByDoc || {}), [docId]: md },
  })),
}))

/**
 * #130：持久化镜像在启动时异步恢复，store 模块早已按「本机 localStorage 为空」
 * 初始化。镜像恢复完成后，用同一套 restoreSession / loadLayoutState 逻辑把
 * 文档目录、当前文档与布局重新载入，保证升级/重装后能看到原来的文档和设置。
 */
export function rehydrateEditorStoreFromStorage(): void {
  const restored = restoreSession(DEFAULT_DOCS)
  const layout = loadLayoutState()
  const saved: Record<string, string> = {}
  if (restored.activeDocId) {
    try { saved[restored.activeDocId] = getDocMd(restored.activeDocId) || '' } catch { /* 读取失败按无基线 */ }
  }
  useEditorStore.setState({
    docs: restored.docs as any,
    docLibraries: restored.docLibraries,
    activeDocId: restored.activeDocId as any,
    nextUntitledIdx: restored.nextUntitledIdx,
    savedMdByDoc: saved,
    showOutline: layout.showOutline,
    showPreview: layout.showPreview,
    showLibrary: layout.showLibrary,
    statusbarCollapsed: layout.statusbarCollapsed,
  })
}

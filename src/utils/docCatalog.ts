import { silentError } from './silentError'

/**
 * 文档目录（标题 / 路径 / 所属库）的持久化。
 *
 * 只存目录，正文仍走现有的 lzeditor-doc-{id} 单键——目录小、可整份覆盖写，
 * 正文大且要按文档独立失效，混在一个键里会互相拖累。
 */

/** builtin 标「来自 DEFAULT_DOCS」，落盘时丢弃、恢复时重建。 */
export interface CatalogEntry {
  id: string
  title: string
  path: string
  libraryId?: string
  /** 真实磁盘路径（Electron 文件选择器/文件关联），git 历史用。 */
  diskPath?: string
  /** UI 语义：内置文档。readme 故意不标——LibraryTree 靠它给 readme 显示「还原出厂」。 */
  system?: boolean
  /** 持久化语义：是否出厂文档。persistCatalog 用这个过滤，落盘时丢掉。 */
  builtin?: boolean
  /** 是否在标签栏打开。关闭标签=置 false 而非删除，文档仍在库、可重开。 */
  open?: boolean
}

export interface Catalog {
  docs: CatalogEntry[]
  docLibraries: Array<{ id: string; name: string }>
  nextUntitledIdx: number
  /** 当前打开的文档；无历史（首次启动 / 上次文档已失效）时为 null，不强制打开 readme。 */
  activeDocId: string | null
}

const CATALOG_KEY = 'lzeditor-catalog'
/** 用户删除过的初始/出厂文档（含 readme 继承文件）：避免下次启动 mergeDocs 又把它加回来。 */
const DELETED_BUILTINS_KEY = 'lzeditor-deleted-builtins'

export function readDeletedBuiltins(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_BUILTINS_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(arr) ? arr.filter((x: unknown) => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

function writeDeletedBuiltins(set: Set<string>): void {
  try { localStorage.setItem(DELETED_BUILTINS_KEY, JSON.stringify([...set])) } catch {}
}

export function markBuiltinDeleted(id: string): void {
  const set = readDeletedBuiltins()
  set.add(id)
  writeDeletedBuiltins(set)
}

export function clearBuiltinDeleted(id: string): void {
  const set = readDeletedBuiltins()
  if (!set.delete(id)) return
  writeDeletedBuiltins(set)
}

export const DEFAULT_LIBRARIES: Array<{ id: string; name: string }> = [
  { id: 'default', name: 'Default' },
]

/**
 * 存目录。builtin 文档从不落盘——它们的正文覆盖本来就在 lzeditor-doc-{id} 里，
 * 出厂内容随代码走，存一份只会随版本漂移成脏数据。
 */
export function persistCatalog(catalog: Catalog): boolean {
  const toStore: Catalog = {
    ...catalog,
    docs: catalog.docs.filter(d => !d.builtin),
  }
  try {
    localStorage.setItem(CATALOG_KEY, JSON.stringify(toStore))
    return true
  } catch (e) {
    silentError('保存文档目录失败', e)
    return false
  }
}

function readCatalog(): Catalog | null {
  try {
    const raw = localStorage.getItem(CATALOG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Catalog>
    if (!parsed || !Array.isArray(parsed.docs)) return null
    return {
      docs: parsed.docs,
      docLibraries: Array.isArray(parsed.docLibraries) ? parsed.docLibraries : DEFAULT_LIBRARIES,
      nextUntitledIdx: typeof parsed.nextUntitledIdx === 'number' ? parsed.nextUntitledIdx : 1,
      activeDocId: typeof parsed.activeDocId === 'string' ? parsed.activeDocId : '',
    }
  } catch (e) {
    silentError('读取文档目录失败', e)
    return null
  }
}

/**
 * 合并：用户文档在前（保留创建顺序），出厂文档在后。
 *
 * 按 id 去重：出厂文档里 id 已存在的不再追加。正常流程下 persistCatalog 不会存
 * 出厂文档，去重只是为了挡住历史脏数据——不然 readme 会重复出现。
 *
 * 条目标记原样保留：readme 出厂时故意不带 system，这里不能替它补上。
 */
export function mergeDocs(
  storedUserDocs: CatalogEntry[],
  builtinDocs: CatalogEntry[],
): CatalogEntry[] {
  const seen = new Set(storedUserDocs.map(d => d.id))
  const deleted = readDeletedBuiltins()
  return [...storedUserDocs, ...builtinDocs.filter(d => !seen.has(d.id) && !deleted.has(d.id))]
}

/**
 * 「空 Untitled」判定：标题是 createDoc 生成的 Untitled-N.md、没存成真实文件
 * （diskPath 为空）、且正文缺失或纯空白 —— 即用户 Ctrl+N 建了但从没写过东西
 * （createDoc 不落盘正文，只有编辑过才会写 lzeditor-doc-{id}）。这类文档每个
 * 会话都会多留一个幽灵标签，恢复时清掉；写过哪怕一个字的（正文非空）一律保留。
 */
function isStaleUntitled(d: CatalogEntry, savedActiveId: string | null | undefined): boolean {
  if (d.builtin || d.diskPath) return false
  if (!/^Untitled-\d+\.md$/i.test(d.title || '')) return false
  if (d.id === savedActiveId) return false
  try {
    const raw = localStorage.getItem(`lzeditor-doc-${d.id}`)
    if (!raw) return true
    const parsed = JSON.parse(raw) as { md?: string }
    return (parsed?.md || '').trim() === ''
  } catch {
    return false
  }
}

/**
 * 恢复整场会话。没有任何存档、或存档指向的文档已被删掉时，回落到出厂列表。
 *
 * 没有任何存档时原样返回 builtinDocs——readme 必须保持不带 system 标记，
 * 强标 true 会改变 DocumentMetaBar / LibraryPanel 的用户文档计数。
 */
export function restoreSession(
  builtinDocs: CatalogEntry[],
): Catalog {
  const stored = readCatalog()
  if (!stored) {
    return {
      docs: builtinDocs.slice(),
      docLibraries: DEFAULT_LIBRARIES,
      nextUntitledIdx: 1,
      // 无存档：不强制打开出厂文档（readme），留给欢迎/空态（优化 #53）。
      activeDocId: null,
    }
  }
  const pruned = stored.docs.filter(d => !isStaleUntitled(d, stored.activeDocId))
  const exists = pruned.some(d => d.id === stored.activeDocId)
  return {
    docs: mergeDocs(pruned, builtinDocs),
    docLibraries: stored.docLibraries.length > 0 ? stored.docLibraries : DEFAULT_LIBRARIES,
    nextUntitledIdx: Math.max(1, stored.nextUntitledIdx),
    // 上次打开的文档已不存在（含被上面的空 Untitled 清理）：不回落 readme（优化 #53）。
    activeDocId: exists ? stored.activeDocId : null,
  }
}

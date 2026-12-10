import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react'
import { mdToHtml } from './utils/mdToHtml'
import { shouldShowRightPreview, shouldShowRightPanel, shouldShowCenterColumn } from './utils/modeLayout'
import { countWords, countChars } from './utils/textStats'
import { saveCurrentDoc as saveDoc } from './utils/saveCurrentDoc'
import { unsavedOpenDocIds, consumeBaselinePending } from './utils/unsaved'
import { Toolbar } from './components/layout/Toolbar'
import { LeftNav } from './components/layout/LeftNav'
import { DocumentMetaBar } from './components/layout/DocumentMetaBar'
import { Footer } from './components/layout/Footer'
import { SettingsDialog } from './components/panels/SettingsDialog'
import { ExportDialog } from './components/panels/ExportDialog'
import { HistoryPanel } from './components/panels/HistoryPanel'
import { StyleMainPanel } from './components/panels/StyleMainPanel'
import { CodeEditor } from './components/editor/CodeEditor'
import { MilkdownEditor } from './components/editor/MilkdownEditor'
import { getDocMd, saveDocBody } from './utils/docSource'
import { useEditCodeScrollSync } from './hooks/editCodeScrollSync'
import { SlideMode } from './components/editor/SlideMode'
import { SearchPanel } from './components/panels/SearchPanel'
import { LibraryPanel } from './components/panels/LibraryPanel'
import { SidebarOutline } from './components/sidebar/SidebarOutline'
import { SidebarPreview } from './components/sidebar/SidebarPreview'
import { ImageDialog } from './components/panels/ImageDialog'
import { LinkDialog } from './components/panels/LinkDialog'
import { CodeDialog } from './components/panels/CodeDialog'
import { FormulaDialog } from './components/panels/FormulaDialog'
import { TableDropdown } from './components/panels/TableDropdown'
import { AIPanel } from './components/editor/AIPanel'
// 两个重量级对话框按需加载：emoji-picker-react 约 40MB、echarts 约 61MB，
// 静态 import 会让首屏主 chunk 白涨 1MB+，而它们只在弹窗打开时才需要
const EmojiDialog = lazy(() => import('./components/panels/EmojiDialog').then(m => ({ default: m.EmojiDialog })))
const ChartDialog = lazy(() => import('./components/panels/ChartDialog').then(m => ({ default: m.ChartDialog })))
// 邮件预览携带 emailmd（MJML 编译链，较大）：懒加载，主 chunk 不背体积。
const EmailPreview = lazy(() => import('./components/panels/EmailPreview').then(m => ({ default: m.EmailPreview })))
import { useEditorStore, switchDocSilently } from './store/editorStore'
import { useSettingsStore } from './store/settingsStore'
import { getEditorFacade } from './components/editor/facade/registry'
import { useAIStore } from './store/aiStore'
import { setAIDocCreator } from './hooks/useAI'
import { useTheme } from './hooks/useTheme'
import { usePresence } from './hooks/usePresence'
import { useElectronBridge } from './hooks/useElectronBridge'
import { useTypographyOverrides } from './hooks/useTypographyOverrides'
import { WelcomeScreen } from './components/layout/WelcomeScreen'
import { pickFolderFiles, importFolderFiles, pickFile, importSingleFile, openMarkdownDoc } from './utils/docImport'
import { buildTableMd } from './utils/tableMd'
import { silentError } from './utils/silentError'

/** HTML 属性值转义（对齐图片、新标签页链接走 HTML 输出时用）。 */
const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const buildImageMd = (url: string, alt: string, align: 'top' | 'left' | 'right' | undefined) => {
  // 左右浮动只能用 HTML（markdown 没有对齐语法）。居中用标准 markdown 图片：
  // 预览/编辑器 CSS 会把「独占一段的图片」居中，源码比一行 HTML 短得多。
  if (align === 'left' || align === 'right') {
    return `\n\n<img src="${escAttr(url)}" alt="${escAttr(alt)}" style="float:${align}">\n\n`
  }
  return `\n\n![${alt.replace(/\]/g, '\\]')}](${url})\n\n`
}

const CHART_TYPE_LABEL: Record<string, string> = { line: '折线图', bar: '柱状图', pie: '饼图', scatter: '散点图' }

/** 隐藏首次启动欢迎页（sessionStorage 记住，本会话不再弹出）。 */
const dismissWelcome = () => useEditorStore.getState().setShowWelcome(false)

/** 打开文件夹并批量导入其中的 Markdown 文件。 */
async function openFolderAndImport(): Promise<void> {
  const files = await pickFolderFiles()
  if (files) await importFolderFiles(files)
}

function App() {
  useTheme()
  useTypographyOverrides()
  const openPanel = useEditorStore(s => s.openPanel)
  const insertPanel = useEditorStore(s => s.insertPanel)
  const appMode = useEditorStore(s => s.appMode)
  const setAppMode = useEditorStore(s => s.setAppMode)
  const codeMode = useEditorStore(s => s.codeMode)
  const setCodeMode = useEditorStore(s => s.setCodeMode)
  const codeModeCursor = useEditorStore(s => s.codeModeCursor)
  const showOutline = useEditorStore(s => s.showOutline)
  const showPreview = useEditorStore(s => s.showPreview)
  const showLibrary = useEditorStore(s => s.showLibrary)
  const showWelcome = useEditorStore(s => s.showWelcome)
  const activeDocId = useEditorStore(s => s.activeDocId)
  const docsMd = useEditorStore(s => s.docsMd || {})
  const navMode = useSettingsStore(s => s.navMode || 'top')
  // 优化 #74/#80：内容主题决定编辑/代码/排版/历史模式视图与顶栏/左导航的底色。
  // data-content-theme 挂在 .app 根上，content-theme-sync.css 据此把 --doc-bg/--bg-rgb
  // 提升到全局，让 chrome 与模式视图随内容主题一起变（暗色由 html[data-theme="dark"] 判定）。
  const contentTheme = useSettingsStore(s => s.contentTheme || 'paper')
  const editCodeSplit = useSettingsStore(s => s.editCodeSplit === true)
  // #148：分屏模式——设置开启后编辑内容与即时预览常驻左右分屏；预览关闭按钮会同时关掉它。
  const editPreviewSplit = useSettingsStore(s => s.editPreviewSplit === true)
  // 邮件模式——页脚「邮件模式」按钮开启后，编辑器与 emailmd 邮件预览左右 50/50 分屏。
  const emailMode = useSettingsStore(s => s.emailMode === true)
  const updateSetting = useSettingsStore(s => s.updateSetting)
  // #125：编辑/代码左右分屏开启时，两侧按滚动比例同步（滚动任一侧另一侧随动）。
  // 传入 appMode：切到历史/阅读等页面再切回编辑时编辑区会重建，需重新绑定滚动容器。
  useEditCodeScrollSync(editCodeSplit, appMode)
  const showSearch = useEditorStore(s => s.showSearch)

  // 面板打开时让编辑器失去焦点
  useEffect(() => {
    const hasPanel = openPanel !== 'none' || insertPanel !== 'none' || showSearch
    if (!hasPanel) return
    try {
      // yeli 画布聚焦的是块级 contenteditable，CM6 时代 blur 的是 view.contentDOM；
      // 这里 blur 掉画布 shell 内的焦点元素即可（面板打开时编辑器应让位）。
      const active = document.activeElement
      if (active instanceof HTMLElement && active.closest('.code-editor-shell')) active.blur()
    } catch {}
  }, [openPanel, insertPanel, showSearch])

  const closePanel = () => useEditorStore.getState().setOpenPanel('none')
  const closeInsert = () => useEditorStore.getState().setInsertPanel('none')

  // 同步 appMode 和 codeMode
  useEffect(() => {
    if (appMode === 'code' && !codeMode) setCodeMode(true)
    if (appMode === 'edit' && codeMode) setCodeMode(false)
  }, [appMode, codeMode, setCodeMode])

  // 启动时按「下次启动自动打开最后编辑的文档」还原
  useEffect(() => {
    try {
      const es = useEditorStore.getState()
      const reopen = useSettingsStore.getState().reopenLastDoc !== false
      const last = reopen ? localStorage.getItem('lzeditor-last-doc') : null
      // 静默切换：还原上次文档不该连带关掉欢迎页；但「自动打开最后文档」
      // 本身要求直接进入文档，所以切换后必须把欢迎页收起，否则用户看到
      // 的仍是欢迎页，功能看起来没生效。
      if (last && es.docs.some((d: any) => d.id === last)) {
        switchDocSilently(() => es.switchDoc(last))
        es.setShowWelcome(false)
        return
      }
      // 关闭「自动打开最后文档」或没有可恢复的文档时，显示欢迎主界面。
      // 不能只依赖 showWelcome 的初始值（sessionStorage 会让同一会话的刷新不再显示）。
      es.setShowWelcome(true)
    } catch (e) { silentError('恢复上次打开的文档失败', e) }
  }, [])

  // #107：注册「AI 生成 → 新建 md」入口。欢迎页/未开文档时 useAI.applyToDoc
  // 没有 facade，经此回调把内容落成一篇新文档（标题取首个 # 标题）。
  useEffect(() => {
    setAIDocCreator((content) => {
      const es = useEditorStore.getState()
      // 有活动文档时返回 false，让 applyToDoc 走常规 facade 路径（欢迎页无 activeDocId）。
      if (es.activeDocId != null) return false
      const m = content.match(/^#\s+(.+)$/m)
      const raw = m ? m[1].trim().replace(/[*_`]/g, '') : ''
      const title = (raw ? raw.slice(0, 40) : `AI-${Date.now().toString(36)}.md`)
      openMarkdownDoc(/\.(md|markdown|txt)$/i.test(title) ? title : `${title}.md`, content)
      return true
    })
    return () => setAIDocCreator(() => false)
  }, [])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null
      if (!a) return
      const href = a.getAttribute('href') || ''
      if (!href || href.startsWith('http') || href.startsWith('mailto:')) return
      const es = useEditorStore.getState()

      // 同文档锚点：Chrome 在 contenteditable 内不会执行 fragment 跳转，
      // 必须自己 preventDefault 并滚动，否则点内链完全没反应。
      if (href.startsWith('#')) {
        const anchor = decodeURIComponent(href.slice(1))
        const el = document.getElementById(anchor)
        if (!el) return
        e.preventDefault()
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        es.setActiveTocId(anchor)
        if (location.hash !== href) {
          try { window.history.replaceState(null, '', href) } catch { /* ignore */ }
        }
        return
      }

      const hashAt = href.indexOf('#')
      const docKey = hashAt === -1 ? href : href.slice(0, hashAt)
      const anchor = hashAt === -1 ? '' : href.slice(hashAt + 1)
      const target = es.docs.find((d: any) => d.id === docKey || d.title === docKey)
      if (!target) return
      e.preventDefault()
      es.switchDoc(target.id)
      es.setAppMode('edit')
      if (anchor) {
        setTimeout(() => {
          document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 250)
      }
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  // 全局快捷键（与「快捷键设置」页列出的组合一致）
  useEffect(() => {
    const mod = (e: KeyboardEvent) => e.ctrlKey || e.metaKey

    const toggleAI = () => {
      const s = useAIStore.getState()
      if (s.panelVisible) s.hidePanel()
      else s.showPanel('write', '', { x: Math.max(8, window.innerWidth - 380), y: 120 })
    }

    /** 执行编辑器命令；不在编辑/代码模式时先切回编辑并等 facade 挂载。 */
    const runCommand = (name: string) => {
      const facade = getEditorFacade()
      if (facade) { facade.execCommand(name); return }
      const st = useEditorStore.getState()
      if (st.appMode !== 'edit' && st.appMode !== 'code') {
        st.setAppMode('edit')
        let tries = 0
        const tick = () => {
          const f = getEditorFacade()
          if (f) { f.execCommand(name); return }
          if (++tries < 20) setTimeout(tick, 100)
        }
        setTimeout(tick, 100)
      }
    }

    const onKey = (e: KeyboardEvent) => {
      if (!mod(e)) return
      const es = useEditorStore.getState()
      const key = e.key.toLowerCase()

      // 标题 Ctrl+Alt+1..6 由 CM6 的 headingKeymap 绑定；这里重复调用会变成
      // 「开→关」双重触发，等于什么都没发生，所以不再重复绑定。

      // 应用级 Shift 快捷键先于同名非 Shift 分支（如 Ctrl+Shift+P 不能被打印吃掉）
      if (key === 'd' && e.shiftKey) {
        e.preventDefault(); dismissWelcome(); void openFolderAndImport()
      } else if (key === 'o' && e.shiftKey) {
        e.preventDefault(); dismissWelcome(); es.setShowOutline(!es.showOutline)
      } else if (key === 'p' && e.shiftKey) {
        e.preventDefault()
        if (!es.showWelcome && es.activeDocId != null) {
          const next = !es.showPreview
          es.setShowPreview(next)
          if (next && es.appMode !== 'edit' && es.appMode !== 'code') es.setAppMode('edit')
        }
      } else if (key === 'c' && e.shiftKey) {
        e.preventDefault(); es.setAppMode(es.codeMode ? 'edit' : 'code')
      } else if (key === 'r' && e.shiftKey) {
        e.preventDefault(); es.setAppMode(es.appMode === 'slide' ? 'edit' : 'slide'); es.setShowPreview(false)
      } else if (key === 'n') {
        e.preventDefault(); dismissWelcome(); es.createDoc()
      } else if (key === 'o') {
        e.preventDefault(); dismissWelcome(); void pickFile().then(file => { if (file) importSingleFile(file) })
      } else if (key === 's') {
        e.preventDefault(); void saveCurrentDoc()
      } else if (key === 'e' && !e.altKey) {
        e.preventDefault(); dismissWelcome(); es.setOpenPanel('export')
      } else if (e.key === ',') {
        e.preventDefault(); dismissWelcome(); es.setOpenPanel('settings')
      } else if (key === 'f' && !e.shiftKey) {
        e.preventDefault(); es.setSearchFocus('query'); es.setShowSearch(true)
      } else if (key === 'h' && e.shiftKey) {
        e.preventDefault(); es.setSearchFocus('replace'); es.setShowSearch(true)
      } else if (key === 'f' && e.shiftKey) {
        e.preventDefault()
        if (document.fullscreenElement) document.exitFullscreen?.()
        else document.body.requestFullscreen?.()
      } else if (key === 'p' && !e.shiftKey) {
        e.preventDefault(); window.print()
      } else if (e.key === '/') {
        e.preventDefault(); toggleAI()
      } else if (e.altKey && e.code === 'KeyC') {
        e.preventDefault(); runCommand('insert.code-block')
      } else if (e.shiftKey && e.code === 'Digit8') {
        e.preventDefault(); runCommand('insert.bullet-list')
      } else if (e.shiftKey && e.code === 'Digit7') {
        e.preventDefault(); runCommand('insert.numbered-list')
      } else if (e.shiftKey && e.code === 'Digit9') {
        e.preventDefault(); runCommand('insert.task')
      } else if (e.shiftKey && e.code === 'KeyB') {
        e.preventDefault(); runCommand('insert.quote')
      }
    }

    document.addEventListener('keydown', onKey)
    const api = window.electronAPI
    // onMenu* 是 ipcRenderer.on 的包装，必须成对解绑，否则 StrictMode 重挂会叠出重复监听
    const onNew = () => { dismissWelcome(); useEditorStore.getState().createDoc() }
    const onOpen = () => { dismissWelcome(); void pickFile().then(file => { if (file) importSingleFile(file) }) }
    const onExport = () => { dismissWelcome(); useEditorStore.getState().setOpenPanel('export') }
    api?.onMenuNew?.(onNew)
    api?.onMenuOpen?.(onOpen)
    api?.onMenuExport?.(onExport)
    return () => {
      document.removeEventListener('keydown', onKey)
      api?.offMenuNew?.(onNew)
      api?.offMenuOpen?.(onOpen)
      api?.offMenuExport?.(onExport)
    }
  }, [])

  // Electron：同步行为设置给主进程，并处理「从资源管理器打开文档」。
  // 逻辑已抽到 hooks/useElectronBridge（#6 可维护性）。
  useElectronBridge()

  // ── 侧边栏/底部面板的展开与回收过渡（presence 模式：离场动画播完再卸载）──
  // 见下方 showRightPreview 定义后统一声明。

  // 样式面板开闭动画追踪
  const prevAppMode = useRef(appMode)
  const [stylePanelAnimating, setStylePanelAnimating] = useState<string | null>(null)
  useEffect(() => {
    if (appMode === 'style' && prevAppMode.current !== 'style') {
      setStylePanelAnimating('style-panel-in')
      const t = setTimeout(() => setStylePanelAnimating(null), 300)
      return () => clearTimeout(t)
    }
    if (appMode !== 'style' && prevAppMode.current === 'style') {
      setStylePanelAnimating('style-panel-exit')
      const t = setTimeout(() => setStylePanelAnimating(null), 250)
      return () => clearTimeout(t)
    }
    setStylePanelAnimating(null)
    prevAppMode.current = appMode
  }, [appMode])

  // markdown 源码：左右对齐没有 markdown 语法，落 HTML 的 float；渲染管线放行 img/style
  const insertImage = (url: string, alt: string, align?: 'top' | 'left' | 'right') => {
    insertMarkdown(buildImageMd(url, alt, align))
  }
  const uploadImage = (file: File, align?: 'top' | 'left' | 'right') => {
    // #107：欢迎页无 facade 也允许上传图片——读完后经 insertImage 新建文档。
    if (!getEditorFacade() && !useEditorStore.getState().showWelcome) return
    const reader = new FileReader()
    reader.onload = (ev) => insertImage(ev.target?.result as string, file.name, align)
    reader.readAsDataURL(file)
    closeInsert()
  }
  /** 统一插入入口：有编辑器直接锚定光标写入；欢迎页/未开文档则新建一篇并落内容。 */
  const insertIntoEditor = (md: string) => {
    const facade = getEditorFacade()
    // getSelection() 已从 DOM 反推当前光标（A3）：typewriter 未同步时也能锚定光标
    // 而非退化到文末。?? undefined 仅在 DOM 也确定不了时兜底为「追加到文末」。
    if (facade) { facade.insertText(md, facade.getSelection() ?? undefined); closeInsert(); return }
    const cur = useEditorStore.getState()
    // #107：插入弹框在欢迎页也可以操作——新建一篇文档承载内容（相当于新建 md）。
    if (cur.showWelcome || cur.activeDocId == null) {
      const id = cur.createDoc()
      const html = mdToHtml(md)
      cur.updateDoc({ md, html, docsMd: { [id]: md } })
      cur.setSavedMd(id, md)
      saveDocBody(id, md, html)
      closeInsert()
      return
    }
    const pos = cur.codeModeCursor ?? 0
    const content = cur.mdContent
    const newContent = content.slice(0, pos) + md + content.slice(pos)
    cur.setMdContent(newContent)
    const docId = cur.activeDocId
    if (docId) {
      try {
        const html = mdToHtml(newContent)
        cur.updateDoc({ md: newContent, html, docsMd: { [docId]: newContent } })
        saveDocBody(docId, newContent, html)
      } catch (e) { silentError('AI 内容回写文档失败', e) }
    }
    closeInsert()
  }
  const insertMarkdown = (md: string) => insertIntoEditor(md)
  const insertCode = (code: string, lang: string) => {
    insertIntoEditor(`\`\`\`${lang}\n${code}\n\`\`\``)
  }
  const insertLink = (text: string, url: string) => {
    const label = (text.trim() || url).replace(/\s+/g, ' ')
    // 一律用 markdown 链接：HTML `<a>` 在所见即所得里换行后容易被当成原始
    // HTML 显示出来，而且源码更长。「新标签打开」由预览渲染器统一给
    // http(s) 链接加 target/rel（见 utils/markdown/render.ts），不写进正文。
    insertIntoEditor(`[${label}](${url})`)
  }
  const insertFormula = (formula: string) => {
    // 行内 $$f$$（与 CM6 一致）+ 光标锚定，与其它插入行为一致（A3）。
    insertIntoEditor(`$$${formula}$$`)
  }
  const insertChart = (src: string, alt: string, type: string) => {
    // 图表是位图，类型信息只能进 alt 文本（读屏/导出 Word 都能看到）
    const label = `${CHART_TYPE_LABEL[type] ?? '图表'}：${alt}`.replace(/\]/g, '\\]')
    insertIntoEditor(`\n\n![${label}](${src})\n\n`)
  }
  const insertEmoji = (text: string) => {
    insertIntoEditor(text)
  }
  const insertTable = (rows: number, cols: number, data?: string[][], withHeaderRow = true) => {
    if (rows <= 0 || cols <= 0) return
    insertIntoEditor(`\n\n${buildTableMd(rows, cols, data, withHeaderRow)}\n\n`)
  }

  // ── 新编辑器（yeli 区块画布）的受控数据面 ──
  // md 输入：优先 docsMd，其次文档源码兜底（builtin），避免首开空内容。
  // 优化 #53：未打开任何文档时不回落到 readme——编辑器内容为空（不显示 readme）。
  const editorMd = useMemo(() => {
    const docId = activeDocId
    if (!docId) return ''
    if (docsMd?.[docId]) return docsMd[docId]
    return getDocMd(docId) || ''
  }, [activeDocId, docsMd])

  // 打开/切换文档时也要统计：onChange 只在编辑后触发，首开 readme.md 等未编辑
  // 文档时页脚会一直显示 0 字/0 字符。这里随受控 md 变化同步统计。
  // 欢迎页 / 没有打开的文档时不统计：默认主界面显示 0，只有真正打开 md 后
  // 才按文档内容计算。
  useEffect(() => {
    const es = useEditorStore.getState()
    if (showWelcome || !activeDocId) {
      es.setWordCount(0)
      es.setCharCount(0)
      es.setCursorPosition({ line: 1, column: 1 })
      return
    }
    es.setWordCount(countWords(editorMd))
    es.setCharCount(countChars(editorMd))
  }, [editorMd, showWelcome, activeDocId])

  // 大文档输入性能：mdToHtml 在每键同步全量渲染（497KB → ~900ms/键）会卡输入。
  // 修复：md 立即保存（不丢内容），html 计算 + docHTML 更新 + localStorage 走
  // debounce（~180ms 停顿后计算），消除每键同步渲染阻塞。切文档时只更新仍在看的 docHTML。
  const renderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (renderTimerRef.current) clearTimeout(renderTimerRef.current) }, [])

  // 浏览器/LPK 兜底：存在未保存文档时让原生确认拦一下再离开
  // （Electron 主窗口关闭走 Toolbar 的 ConfirmCloseModal 逐个保存）。
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (unsavedOpenDocIds().length) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  // Ctrl+S 保存：逻辑抽到 utils/saveCurrentDoc（关闭未保存文档的「保存并关闭」也复用它）。
  const saveCurrentDoc = useCallback(() => saveDoc(), [])

  // onChange(md) 输出：保真 md 回写 store + docsMd（同步），html 计算与落盘走 debounce。
  const handleEditorChange = useCallback((md: string) => {
    const es = useEditorStore.getState()
    es.setMdContent(md)
    // 真实字数/字符数统计（task 9）：此前 setWordCount/setCharCount 从未被调用，恒为 0。
    es.setWordCount(countWords(md))
    es.setCharCount(countChars(md))
    const docId = es.activeDocId
    if (!docId) return
    // 加载后的首次回显：把序列化文本记为已保存基线，而不是当成用户编辑（#70）。
    if (consumeBaselinePending(docId)) es.setSavedMd(docId, md)
    // 立即保存 md：关文档/切文档不丢最新内容（html 由 debounce 补算）
    es.updateDoc({ md, docsMd: { [docId]: md } })
    if (renderTimerRef.current) clearTimeout(renderTimerRef.current)
    renderTimerRef.current = setTimeout(() => {
      try {
        const html = mdToHtml(md)
        const st = useEditorStore.getState()
        if (st.activeDocId === docId) st.updateDoc({ html })
        saveDocBody(docId, md, html)
      } catch (e) { silentError('编辑器内容回写文档失败', e) }
    }, 180)
  }, [])

  // 编辑/代码模式下编辑区右缘显示唯一一条 scroll rail（优化 #45）：窄轨
  // scroll-rail--preview 常驻 Milkdown/CM6 编辑器右侧，滚动与内容同步。
  // 预览面板（SidebarPreview）的 rail 保持 scroll-rail--hidden（不出现第二条），
  // 仅靠其 .rail-scroller 压制 .sidebar-scroll 的原生滚动条。
  const hideEditorRail = false

  // 右侧预览只在编辑模式下显示：代码/排版/历史/阅读模式都有自己独立的右栏或全宽内容
  // WYSIWYG 模式本身就是整篇渲染视图，再显示预览会同一篇文档渲染两次，故一并排除（见 modeLayout）。
  // 优化 #53：未打开任何文档时也不渲染预览（否则会回落到 readme 内容）。
  // #148：分屏模式开启时预览改在中心区左右分屏（splitPreviewActive），不再走 360px 右栏；
  //       showPreview 只驱动手动切换的窄右栏，与 editPreviewSplit 互斥，避免同屏两份预览。
  // 分屏默认显示：开关（editPreviewSplit）只「武装」分屏，需用户点「即时预览」（showPreview）
  // 才真正进左右分屏；开关开而即时预览未点 → 保持编辑单栏（splitPreviewActive 需二者皆真）。
  // 邮件模式（#email-mode）：页脚按钮开启后，编辑/代码模式的主区改为「编辑器 + 邮件预览」
  // 左右 50/50 分屏，右侧不再是即时预览窄栏。它优先于分屏/窄预览，避免同屏两份预览。
  const emailActive = emailMode && !showWelcome && (appMode === 'edit' || appMode === 'code') && !!activeDocId
  const splitPreviewActive = editPreviewSplit && showPreview && (appMode === 'edit' || appMode === 'code') && !!activeDocId
  // 邮件模式优先：主区已渲染「编辑器 + 邮件预览」50/50，右侧窄预览（SidebarPreview）
  // 必须让位，否则同屏两份预览。emailActive 在此收口（splitPreviewActive 无需再拦——
  // 中心区 email 分支先于分屏分支返回）。
  const showRightPreview = !emailActive && shouldShowRightPreview({ showPreview: showPreview && !editPreviewSplit, appMode }) && !!activeDocId

  // ── 侧边栏/底部面板的展开与回收过渡（presence 模式：离场动画播完再卸载）──
  const libraryPresence = usePresence(showLibrary)
  const outlinePresence = usePresence(showOutline)
  const previewPresence = usePresence(showRightPreview)
  const searchPresence = usePresence(showSearch)

  // ── 中心内容 ──
  const centerContent = (() => {
    // 首次启动：欢迎页替代编辑区，不再默认展开 welcome/README 文档
    if (showWelcome) return <WelcomeScreen />
    if (appMode === 'history') {
      return <HistoryPanel onClose={() => setAppMode('edit')} />
    }
    // 幻灯片模式：按标题分页逐张展示
    if (appMode === 'slide') {
      return <SlideMode />
    }
    // 排版模式不挂源码编辑器：样式面板独占全宽，左侧源码应隐藏（见 modeLayout）。
    if (appMode === 'style') {
      return null
    }
    // 邮件模式（#email-mode）：编辑器 + emailmd 邮件预览左右 50/50 分屏。
    // 左栏编辑器随当前 appMode（code→CodeEditor / 其余→Milkdown WYSIWYG），右栏是懒加载的邮件样式面板。
    if (emailActive) {
      const emailPane = (
        <Suspense fallback={<div className="email-mode-pane email-mode-pane--loading"><span>正在加载邮件预览…</span></div>}>
          <EmailPreview md={editorMd} onClose={() => updateSetting('emailMode', false)} />
        </Suspense>
      )
      if (appMode === 'code') {
        return (
          <div className="email-mode-split">
            <CodeEditor md={editorMd} onChange={handleEditorChange} hideRail={hideEditorRail} splitPreview={false} />
            {emailPane}
          </div>
        )
      }
      return (
        <div className="email-mode-split">
          <MilkdownEditor md={editorMd} onChange={handleEditorChange} hideRail={hideEditorRail} splitPreview={false} />
          {emailPane}
        </div>
      )
    }
    // 编辑 / 代码 两种模式挂编辑器：edit（默认）→ Milkdown WYSIWYG，
    // code → CM6 源码视图。切换经 store.setAppMode 保真（不丢 markdown）。
    if (appMode === 'code') {
      if (splitPreviewActive) {
        // #148：分屏模式开启后，代码模式也左右分屏（源码 + 即时预览各 50%）。
        // #153：编辑器滚动条改用与默认编辑模式一致的悬浮轨（hideRail=hideEditorRail）。
        return (
          <div className="edit-preview-split">
            <CodeEditor md={editorMd} onChange={handleEditorChange} hideRail={hideEditorRail} splitPreview={false} />
            <SidebarPreview split />
          </div>
        )
      }
      return <CodeEditor md={editorMd} onChange={handleEditorChange} hideRail={hideEditorRail} splitPreview={showRightPreview} />
    }
    if (editCodeSplit) {
      // #125：编辑模式开启「显示模式」后，所见即所得编辑与代码左右分屏。
      return (
        <div className="edit-code-split">
          <MilkdownEditor md={editorMd} onChange={handleEditorChange} hideRail={hideEditorRail} splitPreview={showRightPreview} />
          <CodeEditor md={editorMd} onChange={handleEditorChange} hideRail={true} onCloseSplit={() => updateSetting('editCodeSplit', false)} />
        </div>
      )
    }
    if (splitPreviewActive) {
      // #148：编辑模式开启「分屏模式」后，所见即所得编辑与即时预览左右各 50%，
      // 双向滚动同步（SidebarPreview 内置 useScrollSync），关闭按钮退回编辑单栏。
      // #153：编辑器滚动条改用与默认编辑模式一致的悬浮轨（hideRail=hideEditorRail）。
      return (
        <div className="edit-preview-split">
          <MilkdownEditor md={editorMd} onChange={handleEditorChange} hideRail={hideEditorRail} splitPreview={false} />
          <SidebarPreview split />
        </div>
      )
    }
    return <MilkdownEditor md={editorMd} onChange={handleEditorChange} hideRail={hideEditorRail} splitPreview={showRightPreview} />
  })()

  // ── 顶部布局 ──
  const topLayout = (
    <>
      <Toolbar />
      {!showWelcome && (appMode !== 'style' && appMode !== 'history' && appMode !== 'slide') && <DocumentMetaBar />}
      <div className="app-main" style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        {/* 欢迎页只保留顶栏/底栏，左右侧栏和编辑区让位给欢迎页。 */}
        {/* 欢迎页允许打开文档库：其余侧栏仍隐藏 */}
        {libraryPresence.mounted && <LibraryPanel sidebar className={libraryPresence.closing ? 'closing' : ''} />}
        {!showWelcome && outlinePresence.mounted && <SidebarOutline className={outlinePresence.closing ? 'closing' : ''} />}
        {/* 排版模式：centerContent 返回 null（源码编辑器不渲染），样式面板独占全宽 */}
        {centerContent}
        {/* 顶部布局同样要给排版面板留右栏：showRightPreview 已排除 style，
            没有这一段的话点「样式」只会把预览藏掉，面板不出现，看起来像没反应 */}
        {!showWelcome && (appMode === 'style' ? (
          <div className={`app-right-panel app-right-panel--style${stylePanelAnimating ? ` ${stylePanelAnimating}` : ''}`}>
            <div className="style-mode-stack"><StyleMainPanel /></div>
          </div>
        ) : previewPresence.mounted && (appMode === 'edit' || appMode === 'code') && <SidebarPreview className={previewPresence.closing ? 'closing' : ''} />)}
      </div>
      <Footer />
    </>
  )

  // ── 左侧布局：大纲 + 左导航 + 中编辑区 + 右面板 ──
  const leftLayout = (
    <div className="app-left-layout">
      {/* 文档标签栏：横跨全宽，所有侧栏（rail/库/纲/编辑区/右栏）统一贴合其下（#82） */}
      {!showWelcome && (appMode !== 'style' && appMode !== 'history' && appMode !== 'slide') && <DocumentMetaBar />}
      <div className="app-left-body">
      {/* 左导航 */}
      <div className="app-left-nav">
        <LeftNav />
      </div>

      {/* 文档库（rail 右侧，与顶栏一致靠左） */}
      {libraryPresence.mounted && <LibraryPanel sidebar className={libraryPresence.closing ? 'closing' : ''} />}

      {/* 大纲面板（rail 右侧）：关闭时给外层容器挂离场类，让整块宽度收起 */}
      {!showWelcome && outlinePresence.mounted && (
        <div className={`app-outline-panel${outlinePresence.closing ? ' closing' : ''}`}>
          <SidebarOutline />
        </div>
      )}

      {/* 中编辑区：排版模式不渲染（样式面板独占全宽，左侧源码隐藏） */}
      {shouldShowCenterColumn(appMode) && (
        <div className="app-center">
          <div className="app-editor-area">
            {centerContent}
          </div>
        </div>
      )}

      {/* 右面板：样式 > 预览（文档库已移到 rail 左侧栏）。阅读/历史模式由中心内容独占，不留右栏。
          历史模式下 LeftNav 会把 showRightPanel 置 true，若右栏条件不整体排除 history，
          会与中心内容的 history 分支重复渲染同一份 HistoryPanel。
          showRightPanel 是只在 LeftNav 进入样式/历史时置 true 的冗余状态，其它入口退出
          样式后残留 true 会渲染空面板，故不再参与条件（见 modeLayout.shouldShowRightPanel）。 */}
      {!showWelcome && (shouldShowRightPanel({ appMode, showRightPreview }) || (appMode !== 'slide' && appMode !== 'history' && previewPresence.mounted)) && (
        <div className={`app-right-panel${appMode === 'style' ? ' app-right-panel--style' : ' app-right-panel--preview'}${appMode === 'style' && stylePanelAnimating ? ` ${stylePanelAnimating}` : ''}${appMode !== 'style' && previewPresence.closing ? ' closing' : ''}`}>
          {appMode === 'style' ? <div className="style-mode-stack"><StyleMainPanel /></div>
          : <SidebarPreview />}
        </div>
      )}
      </div>
      <Footer />
    </div>
  )

  return (
    <div className={`app${navMode === 'left' ? ' nav-mode-left' : ''}${showWelcome ? ' welcome-mode' : ''}`} data-content-theme={contentTheme} style={{ display: 'flex', flexDirection: navMode === 'left' ? 'row' : 'column', height: '100vh', overflow: 'hidden' }}>
      {navMode === 'left' ? leftLayout : topLayout}
      {searchPresence.mounted && (
        <div className={`search-panel-bar${searchPresence.closing ? ' search-panel-exiting' : ''}`}>
          <SearchPanel onClose={() => useEditorStore.getState().setShowSearch(false)} />
        </div>
      )}

      {openPanel === 'settings' && <SettingsDialog onClose={closePanel} />}
      {openPanel === 'export' && <ExportDialog onClose={closePanel} />}
      {openPanel === 'history' && <HistoryPanel onClose={closePanel} />}
      {openPanel === 'library' && <LibraryPanel onClose={closePanel} />}
      <AIPanel />

      {insertPanel === 'image' && <ImageDialog onClose={closeInsert} onInsert={insertImage} onUpload={uploadImage} codeModeCursor={codeModeCursor} onInsertMarkdown={insertMarkdown} />}
      {insertPanel === 'link' && <LinkDialog onClose={closeInsert} onInsert={insertLink} codeModeCursor={codeModeCursor} onInsertMarkdown={insertMarkdown} />}
      {insertPanel === 'code' && <CodeDialog onClose={closeInsert} onInsert={insertCode} />}
      {insertPanel === 'formula' && <FormulaDialog onClose={closeInsert} onInsert={insertFormula} />}
      {insertPanel === 'table' && (
        <TableDropdown open={true} onToggle={() => closeInsert()} onInsert={insertTable} />
      )}
      <Suspense fallback={null}>
        {insertPanel === 'emoji' && <EmojiDialog onClose={closeInsert} onInsert={insertEmoji} />}
        {insertPanel === 'chart' && <ChartDialog onClose={closeInsert} onInsert={insertChart} />}
      </Suspense>
    </div>
  )
}

export default App

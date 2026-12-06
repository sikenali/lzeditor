import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Editor } from '@milkdown/kit/core'
import { listenerCtx } from '@milkdown/kit/plugin/listener'
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react'
import { configureEditorRoot, withEditorCore } from '../../additional/milkdown/lzeditor/editor/editor-extensions'
import { useSettings } from '../../additional/milkdown/lzeditor/shim/settings-context'
import { useLatest } from '../../additional/milkdown/lzeditor/utils/hooks/useLatest'
import { useEditorRunner } from '../../additional/milkdown/lzeditor/editor/useEditorRunner'
import { createMilkdownEditorFacade } from './facade/milkdown/MilkdownEditorFacade'
import { getEditorFacade, registerEditorFacade } from './facade/registry'
import type { EditorFacade } from './facade/EditorFacade'
import { ScrollRail } from '../ui/ScrollRail'
import { MilkdownLineGutter } from './MilkdownLineGutter'
import { markersFromPreviewDom } from '../../utils/railMarkers'
import { useSettingsStore } from '../../store/settingsStore'
import { useEditorStore } from '../../store/editorStore'
import { markBaselinePending } from '../../utils/unsaved'
import { lineColFromSource, lineContentOffset } from '../../utils/textStats'
import { parseMdOutline } from '../../utils/mdOutline'
import { fontStackFor } from '../../hooks/useTypographyOverrides'
import '../../additional/milkdown/milkdown.css'
import '@milkdown/kit/prose/view/style/prosemirror.css'
import '../../additional/milkdown/lzeditor/theme/content-base.css'
import '../../additional/milkdown/lzeditor/theme/content-themes.css'
import '../../additional/milkdown/lzeditor/editor/milkdown-theme.css'
import '../../additional/milkdown/lzeditor/editor/completion/completion-panel.css'
import '../../additional/milkdown/lzeditor/editor/diagram-zoom.css'
import '../../additional/milkdown/lzeditor/editor/hover/hover-card.css'

/* ═══════════════════════════════════════════════════════════
   Milkdown 可编辑编辑器（WYSIWYG，默认模式）。
   vendored lzeditor 装配（withEditorCore）+ 受控 markdown 初值 +
   markdownUpdated 回调把保真 markdown 带出。docPath 恒 null（无磁盘），
   走 noDiskImages 分支（同 lzeditorPreview）。CSS 由 .lzeditor-editor-shell 作用域。
   挂载时注册自己的 EditorFacade（模式感知），卸载时清除——与 CodeEditor 同构。
   ═══════════════════════════════════════════════════════════ */

interface MilkdownEditorProps {
  /** 受控 markdown 初值/外部写入（切换文档时用）。 */
  md: string
  /** 每次编辑后带出保真 markdown（App 回写 store）。 */
  onChange: (md: string) => void
  /** 挂载就绪后提供已注册的 facade（可选，App 一般不直接用）。 */
  onReady?: (facade: EditorFacade) => void
  /** 预览分屏时隐藏编辑区导航 rail（避免与预览 rail 重复，优化 #6）。 */
  hideRail?: boolean
  /** 即时预览打开时触发 rail 靠拢/辐射动画（#124）。 */
  splitPreview?: boolean
}

function EditableEditor({ md, onChange, onReady, shellRef }: MilkdownEditorProps & { shellRef: React.RefObject<HTMLDivElement | null> }) {
  const { settings, t } = useSettings()
  const autoPair = useSettingsStore((s) => s.autoPair)
  const autoCompleteMarkdownPairs = useSettingsStore((s) => s.autoCompleteMarkdownPairs)
  const showLineNumbers = useSettingsStore((s) => s.showLineNumbers)
  const smartQuotes = useSettingsStore((s) => s.smartQuotes)
  const cornerQuotes = useSettingsStore((s) => s.cornerQuotes)
  const autoSpaceCJK = useSettingsStore((s) => s.autoSpaceCJK)
  const fullwidthSymbols = useSettingsStore((s) => s.fullwidthSymbols)
  const allowMarkdownSymbols = useSettingsStore((s) => s.allowMarkdownSymbols)
  // 把设置中心里的自动配对/自动补全/代码行号接到 lzeditor 的 settings 上：
  // 这些插件通过 `() => settings.current.*` 实时读取，所以切换开关即时生效。
  const settingsRef = useLatest({
    ...settings,
    autoCloseBrackets: autoPair !== false,
    autoCloseMarks: autoCompleteMarkdownPairs !== false,
    codeLineNumbers: showLineNumbers === true,
    smartQuotes: smartQuotes !== false,
    cornerQuotes: cornerQuotes === true,
    autoSpaceCJK: autoSpaceCJK !== false,
    fullwidthSymbols: fullwidthSymbols === true,
    allowMarkdownSymbols: allowMarkdownSymbols !== false,
  })
  const docPathRef = useLatest<string | null>(null)
  const labelRef = useLatest(t.splitPreview)
  const onChangeRef = useLatest(onChange)
  const runner = useEditorRunner()
  const facadeRef = useRef<EditorFacade | null>(null)

  // 命令入口就绪后创建并注册 facade（模式感知：哪个编辑器活着注册哪个）。
  useEffect(() => {
    if (!runner) return
    const facade = createMilkdownEditorFacade(runner, shellRef.current)
    facadeRef.current = facade
    registerEditorFacade(facade)
    onReady?.(facade)
    // 代码模式 → 编辑模式：沿用切换前的光标行（此前总是回到第 1 行）。
    // setSelection + focus 让焦点行滚到可视区顶部，与代码模式的恢复观感一致。
    const cursor = useEditorStore.getState().cursorPosition
    if (cursor?.line > 1) {
      const off = lineContentOffset(facade.getText(), cursor.line)
      facade.setSelection(off, off)
      facade.focus()
    }
    // 光标行列跟踪 → cursorPosition（task 9）。onSelectionChange 收到的是
    // ProseMirror 偏移（非源码偏移），必须经 facade.getSelection() 换回源码偏移
    // 再换算 1-based 行列——WYSIWYG 文档没有 `# `/`- ` 等标记，直接把 PM 偏移当
    // 源码偏移算出的行号偏小（可能停在首行），导致状态栏与模式切换恢复都错位。
    //
    // 性能：光标换算要序列化文档/按块取长度，大文档下每次光标移动都算会明显卡。
    // 这里节流到约 150ms 一次（尾随更新），状态栏行号不需要逐键精确。
    let cursorTimer: ReturnType<typeof setTimeout> | null = null
    let lastCursorAt = 0
    const updateCursor = () => {
      const srcSel = facade.getSelection()
      if (!srcSel) return
      const { line, column } = lineColFromSource(facade.getText(), srcSel.from)
      useEditorStore.getState().setCursorPosition({ line, column })
    }
    const unsubscribeCursor = facade.onSelectionChange((sel) => {
      if (!sel) return
      const now = Date.now()
      const elapsed = now - lastCursorAt
      if (elapsed >= 150) {
        lastCursorAt = now
        updateCursor()
        return
      }
      if (cursorTimer) return
      cursorTimer = setTimeout(() => {
        cursorTimer = null
        lastCursorAt = Date.now()
        updateCursor()
      }, 150 - elapsed)
    })
    // ProseMirror 在标题最左侧（marker 区）落光标时，源码映射可能退回到文档首块，
    // 导致大纲高亮跳到第一个标题。点击标题时用标题在文档中的序号兜底修正行号。
    const shell = shellRef.current
    const onEditorClick = (e: MouseEvent): void => {
      const target = e.target as HTMLElement | null
      const heading = target?.closest('h1,h2,h3,h4,h5,h6') as HTMLElement | null
      if (!heading || !heading.closest('.ProseMirror') || !shell) return
      const headings = Array.from(shell.querySelectorAll<HTMLElement>(
        '.ProseMirror h1,.ProseMirror h2,.ProseMirror h3,.ProseMirror h4,.ProseMirror h5,.ProseMirror h6',
      ))
      const index = headings.indexOf(heading)
      if (index < 0) return
      const item = parseMdOutline(facade.getText())[index]
      if (!item) return
      // 等 ProseMirror 的 selectionUpdated 先落盘，再覆盖错误映射，
      // 否则会被随后的 selection 事务又写回错误行。
      setTimeout(() => {
        const cur = useEditorStore.getState().cursorPosition
        if (cur?.line !== item.line) {
          useEditorStore.getState().setCursorPosition({ line: item.line, column: 1 })
        }
      }, 0)
    }
    shell?.addEventListener('click', onEditorClick)
    return () => {
      shell?.removeEventListener('click', onEditorClick)
      unsubscribeCursor()
      if (cursorTimer) clearTimeout(cursorTimer)
      if (getEditorFacade() === facade) registerEditorFacade(null)
      facadeRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner])

  // 外部源码变化（切文档/导入/回滚）：与当前保真输出不同才 setText（不重置光标）。
  useEffect(() => {
    const facade = facadeRef.current
    if (!facade || facade.getText() === md) return
    const st = useEditorStore.getState()
    const docId = st.activeDocId
    const wasClean = !!docId && st.savedMdByDoc?.[docId] === md
    // 干净文档加载后，把紧随的序列化回显记为已保存基线（脏文档保留原基线）。
    if (wasClean && docId) markBaselinePending(docId)
    facade.setText(md)
  }, [md])

  useEditor((root) =>
    withEditorCore(
      Editor.make().config((ctx) => {
        configureEditorRoot(ctx, root, md, () => labelRef.current)
        // 每次编辑把保真 markdown 带出（markdownUpdated 已序列化）
        ctx.get(listenerCtx).markdownUpdated((_c, next) => onChangeRef.current(next))
      }),
      {
        settings: settingsRef,
        docPath: docPathRef,
        currentLine: () => useSettingsStore.getState().currentLine !== false,
        focusMode: () => useSettingsStore.getState().focusMode === true,
        // 无磁盘后端：noDiskImages 为 no-op 插件，关闭 disk 图片/链接管线
        noDiskImages: () => () => {},
      },
    ),
  )

  return <Milkdown />
}

export const MilkdownEditor: React.FC<MilkdownEditorProps> = (props) => {
  const shellRef = useRef<HTMLDivElement | null>(null)
  const defaultFontSize = useSettingsStore((s) => s.defaultFontSize)
  const contentTheme = useSettingsStore((s) => s.contentTheme || 'paper')
  const lineHeight = useSettingsStore((s) => s.lineHeight)
  const editorFont = useSettingsStore((s) => s.editorFont)
  const contentWidth = useSettingsStore((s) => s.contentWidth)
  const enableSpellCheck = useSettingsStore((s) => s.enableSpellCheck)
  const spellCheckLang = useSettingsStore((s) => s.spellCheckLang)
  const tabSize = useSettingsStore((s) => s.tabSize)
  const softWrap = useSettingsStore((s) => s.softWrap)
  // 行号栏用「编辑器实际序列化出来的 md」，与光标行列（facade.getSelection 的源偏移）
  // 用同一份文本，避免初始 md 与序列化文本的块边界不同导致行号对不上。
  const [gutterMd, setGutterMd] = useState(props.md)
  useEffect(() => { setGutterMd(props.md) }, [props.md])
  useEffect(() => {
    let alive = true
    let tries = 0
    const tick = () => {
      if (!alive) return
      const facade = getEditorFacade()
      if (facade) {
        const text = facade.getText()
        if (text) setGutterMd(text)
        return
      }
      if (++tries < 50) setTimeout(tick, 100)
    }
    tick()
    return () => { alive = false }
  }, [props.md])

  // 预览滚动同步需要编辑器滚动容器（优化 #9）：把 .milkdown 交给 store，
  // ScrollSync 在 CM6 桥缺失（Milkdown 是 ProseMirror）时按比例回退同步。
  // .milkdown 由 MilkdownProvider 异步挂载，用 MutationObserver 等它出现。
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    let scroller: HTMLDivElement | null = null
    const bind = () => {
      if (!scroller) {
        scroller = shell.querySelector<HTMLDivElement>('.milkdown')
        if (scroller) useEditorStore.getState().setEditorContentRef(scroller)
      }
    }
    bind()
    const obs = new MutationObserver(bind)
    obs.observe(shell, { childList: true, subtree: true })
    return () => {
      obs.disconnect()
      useEditorStore.getState().setEditorContentRef(null)
    }
  }, [])

  // 编辑设置里的字号 / 行高同样作用于 WYSIWYG，否则两种编辑模式正文尺度不一致。
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    shell.style.setProperty('--cm-font-size', `${defaultFontSize}px`)
    shell.style.setProperty('--cm-line-height', lineHeight || '1.8')
    // content-themes.css 为纸面主题写死了 --doc-line-height: 27.33px，
    // 会压过 milkdown.css 的 var(--cm-line-height)。内联写 --doc-line-height
    // 才能让「行高」设置真正作用于所见即所得正文。
    shell.style.setProperty('--doc-line-height', lineHeight || '1.8')
    // 字体族也要接进所见即所得。content-themes.css 为纸面主题写死了
    // .milkdown 的 font-family，--doc-font 会被它压过；直接给 .milkdown
    // 写内联字体（最高优先级），设置「默认字体」才能在编辑模式生效。
    const applyFont = () => {
      const md = shell.querySelector<HTMLElement>('.milkdown')
      if (md) md.style.fontFamily = fontStackFor(editorFont)
    }
    applyFont()
    const obs = new MutationObserver(applyFont)
    obs.observe(shell, { childList: true, subtree: true })
    return () => obs.disconnect()
  }, [defaultFontSize, lineHeight, editorFont])
  // 拼写检查 / tab 宽度 / 软换行：Milkdown 的 ProseMirror DOM 挂载后才存在，
  // 用 MutationObserver 在出现时应用（与上面拿滚动容器的做法一致）。
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    const apply = () => {
      const pm = shell.querySelector<HTMLElement>('.ProseMirror')
      if (!pm) return
      pm.spellcheck = enableSpellCheck !== false
      pm.setAttribute('lang', spellCheckLang || 'zh-CN')
      pm.style.tabSize = String(tabSize || 2)
      pm.style.whiteSpace = softWrap === false ? 'pre' : ''
    }
    apply()
    const obs = new MutationObserver(apply)
    obs.observe(shell, { childList: true, subtree: true })
    return () => obs.disconnect()
  }, [enableSpellCheck, spellCheckLang, tabSize, softWrap])
  // 内容列宽跟随编辑设置（G14）：默认 760px，用户可调 960/1024/1200/1280
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    shell.style.setProperty("--document-width", `${contentWidth}px`)
  }, [contentWidth])
  // G13 纸面必须跟随 app 亮/暗，不能跟 OS prefers-color-scheme。vendored
  // content-themes.css 的 [data-content-theme=…] 只按 shell 上的 data-theme
  // 或 OS 媒体查询选 token，所以壳必须镜像 app data-theme（同 lzeditorPreview）。
  // 注意：这里只镜像 data-theme，不再内联钉死 --doc-bg。曾把 --doc-bg 钉在壳
  // inline 上（命中旧 plan 的字面 #1C1C1F），内联优先级压过了 content-themes.css
  // 的 [data-content-theme=…] 块，导致内容主题切换时背景不随主题变。内容主题
  // 应完全由 content-themes.css 控制（亮/暗 token 随 data-theme 镜像切换）。
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    const root = document.documentElement
    const apply = () => {
      const theme = root.getAttribute('data-theme')
      if (theme === 'dark' || theme === 'light') shell.setAttribute("data-theme", theme)
      else shell.removeAttribute('data-theme')
    }
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  const getScroller = useCallback(
    () => shellRef.current?.querySelector<HTMLElement>('.milkdown') ?? null,
    [],
  )
  // WYSIWYG 的块已经渲染在 DOM 里，直接量真实位置（图片 / 代码块高度可变，
  // 按源码行号比例定位会漂）。源码模式才退回行号比例。
  const getMarkers = useCallback(
    () => markersFromPreviewDom(
      shellRef.current?.querySelector<HTMLElement>('.ProseMirror') ?? null,
      shellRef.current?.querySelector<HTMLElement>('.milkdown') ?? null,
    ),
    [],
  )
  return (
    <div className="lzeditor-editor-shell" data-content-theme={contentTheme} ref={shellRef}>
      <MilkdownProvider>
        <EditableEditor {...props} shellRef={shellRef} />
      </MilkdownProvider>
      {/* WYSIWYG 行号栏（优化 #28）：绝对定位兄弟，不触碰 Milkdown DOM */}
      <MilkdownLineGutter md={gutterMd} getScroller={getScroller} />
      {!props.hideRail && (
        <ScrollRail
          getScroller={getScroller}
          getMarkers={getMarkers}
          version={props.md}
          ariaLabel="编辑区文档导航"
          className="scroll-rail--preview"
          split={props.splitPreview}
        />
      )}
    </div>
  )
}

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useEditorStore } from '../../store/editorStore'
import { mdToHtml } from '../../utils/mdToHtml'
import { getDocMd } from '../../utils/docSource'
import { parseMdOutline } from '../../utils/mdOutline'
import { registerOutlineJumper, clearOutlineJumper } from '../../utils/outlineJump'
import { tagToKind, type BlockKind } from '../../utils/blockKind'
import { paginateSlides, type Slide, type SlideBlock } from '../../utils/slidePagination'
import { OWN_ACTION } from '../../utils/markdown/lines'
import { renderMermaidBlocks } from '../../utils/markdown/mermaid'
import { renderEchartsBlocks } from '../../utils/markdown/echarts'
import { useSettingsStore } from '../../store/settingsStore'
import { resolveTheme } from '../../hooks/useTheme'
import { renderAcksArticleWithVars } from '../../styles/acks-themes'
import { useStyleModeStore } from '../../store/styleModeStore'
import { DEFAULT_TYPOGRAPHY_THEME } from '../../styles/acks-mapping'

/**
 * 幻灯片模式（#146）：按 H1/H2/H3 标题分页的单屏演示，带 logo/水印/下一张 mini 预览。
 * 内容用 ACKS 主题化渲染（与即时预览同源），背景随内容主题。
 */

const MIN_FONT = 16
const MAX_FONT = 40
const LAYOUT_LABELS: Record<string, string> = { narrow: '窄栏', normal: '标准', wide: '宽屏' }
const LAYOUTS = ['narrow', 'normal', 'wide'] as const
const CONTENT_W: Record<string, number> = { narrow: 620, normal: 780, wide: 940 }

export const SlideMode: React.FC = () => {
  const activeDocId = useEditorStore((s) => s.activeDocId)
  const docsMd = useEditorStore((s) => s.docsMd)
  const readFontSize = useEditorStore((s) => s.readFontSize)
  const setReadFontSize = useEditorStore((s) => s.setReadFontSize)
  const readLayout = useEditorStore((s) => s.readLayout)
  const setReadLayout = useEditorStore((s) => s.setReadLayout)
  const setAppMode = useEditorStore((s) => s.setAppMode)
  const setActiveTocId = useEditorStore((s) => s.setActiveTocId)

  const appTheme = useSettingsStore((s) => s.theme)
  const contentTheme = useSettingsStore((s) => s.contentTheme || 'paper')
  const typographyTheme = useSettingsStore((s) => s.typographyTheme)
  const themeOverrides = useStyleModeStore((s) => s.themeOverrides)
  const fineTuning = useStyleModeStore((s) => s.fineTuning)
  // #146：幻灯片按标题分页，必须让 H1/H2/H3 保持真实标题标签（否则 ACKS 微信兼容模式
  // 会把 H2/H3 改写成 <section> 并丢 data-line，标题分页就失效）。
  const effectiveOverrides = useMemo(() => ({
    ...themeOverrides,
    ...fineTuning,
    bodySize: fineTuning.bodyFontSize,
    lineHeight: fineTuning.lineHeightOverride,
    wechatSectionHeading: false,
  }), [themeOverrides, fineTuning])

  const md = useMemo(() => {
    const docId = activeDocId || 'readme'
    return docsMd?.[docId] || getDocMd(docId) || ''
  }, [activeDocId, docsMd])

  const themed = useMemo(() => {
    if (!md.trim()) return { html: '', vars: {} as Record<string, string> }
    try {
      const base = mdToHtml(md, undefined, { lines: true }) || ''
      return renderAcksArticleWithVars(base, typographyTheme || DEFAULT_TYPOGRAPHY_THEME, effectiveOverrides)
    } catch {
      return { html: '', vars: {} as Record<string, string> }
    }
  }, [md, typographyTheme, effectiveOverrides])
  const html = themed.html

  const toc = useMemo(() => parseMdOutline(md), [md])

  const probeRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)

  const [slides, setSlides] = useState<Slide[]>([])
  const [current, setCurrent] = useState(0)
  const [wrapperOpen, setWrapperOpen] = useState('')
  const [previewVisible, setPreviewVisible] = useState(false)
  const [contentScale, setContentScale] = useState(1)

  // 从主题化 HTML 拆块 → 标题分页。标题级别取自真实 h1-h6 标签。
  useLayoutEffect(() => {
    const probe = probeRef.current
    if (!probe || !html) {
      setSlides([])
      setWrapperOpen('')
      return
    }
    probe.innerHTML = html
    const article = probe.children.length === 1 && probe.children[0].matches('section.md-doc, section.ms-doc')
      ? probe.children[0] as HTMLElement
      : null
    const kids = Array.from((article ?? probe).children)
    if (!kids.length) {
      setSlides([])
      setWrapperOpen('')
      return
    }
    if (article) {
      const clone = article.cloneNode(false) as HTMLElement
      setWrapperOpen(clone.outerHTML.replace(/<\/section>$/, ''))
    } else {
      setWrapperOpen('')
    }
    const blocks: SlideBlock[] = kids.map((el) => {
      const tag = el.tagName.toLowerCase()
      const m = /^h([1-6])$/.exec(tag)
      return {
        html: el.outerHTML,
        kind: tagToKind(el.tagName) as BlockKind,
        headingLevel: m ? Number(m[1]) : 0,
        line: Number(el.getAttribute('data-line')) || 0,
      }
    })
    setSlides(paginateSlides(blocks))
  }, [html])

  const total = slides.length
  const maxIndex = Math.max(0, total - 1)

  useEffect(() => {
    setCurrent((c) => Math.min(c, maxIndex))
  }, [maxIndex])

  const go = useCallback((dir: 1 | -1) => {
    setCurrent((c) => Math.max(0, Math.min(c + dir, maxIndex)))
  }, [maxIndex])

  const jumpTo = useCallback((i: number) => {
    setCurrent(Math.max(0, Math.min(i, maxIndex)))
  }, [maxIndex])

  const currentSlide = slides[current]
  const nextSlide = slides[current + 1]

  const slideHtml = useCallback((slide: Slide | undefined): string => {
    if (!slide) return ''
    const inner = slide.blocks.map((b) => b.html).join('')
    return wrapperOpen ? `${wrapperOpen}${inner}</section>` : inner
  }, [wrapperOpen])

  // 溢出：内容高于画布时缩放适配（保底也可在内部滚）。
  useLayoutEffect(() => {
    const content = contentRef.current
    const canvas = canvasRef.current
    if (!content || !canvas) { setContentScale(1); return }
    const avail = canvas.clientHeight - 56
    const need = content.scrollHeight
    if (need > avail && avail > 0) setContentScale(Math.max(0.5, Math.min(1, avail / need)))
    else setContentScale(1)
  }, [currentSlide, readFontSize, readLayout])

  // 键盘：↑=上一张，↓=下一张，Home/End 首末；忽略可编辑目标
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable
        || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
      if (e.key === 'ArrowDown') { e.preventDefault(); go(1) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); go(-1) }
      else if (e.key === 'Home') { e.preventDefault(); jumpTo(0) }
      else if (e.key === 'End') { e.preventDefault(); jumpTo(maxIndex) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, jumpTo, maxIndex])

  // 点画布左右半屏翻页：点在链接/按钮/输入框上不算
  const onCanvasClick = (e: React.MouseEvent): void => {
    const target = e.target
    if (!(target instanceof Element)) return
    if (e.button !== 0 || e.detail > 1) return
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
    if (target.closest(OWN_ACTION)) return
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    if (e.clientX > rect.left + rect.width / 2) go(1)
    else go(-1)
  }

  // 当前页对应章节写进 store，统一大纲据此高亮
  useEffect(() => {
    const startLine = currentSlide?.blocks.find((b) => b.line > 0)?.line
    if (startLine === undefined) { setActiveTocId(''); return }
    const idx = toc.findIndex((it) => it.line - 1 >= startLine)
    setActiveTocId(idx < 0 ? '' : toc[Math.max(0, idx - 1)]?.id || '')
  }, [currentSlide, toc, setActiveTocId])

  // 大纲跳转：任意标题（含 H4+）落到其所属/最近的 H1-H3 幻灯片
  const jumperRef = useRef<(id: string) => void>(() => {})
  jumperRef.current = (id) => {
    const it = toc.find((i) => i.id === id)
    if (!it) return
    let target = 0
    for (let i = 0; i < slides.length; i++) {
      if (slides[i].headingLevel >= 1 && slides[i].line <= it.line - 1) target = i
    }
    jumpTo(target)
  }
  useEffect(() => {
    registerOutlineJumper((id) => jumperRef.current(id))
    return () => clearOutlineJumper()
  }, [])

  // mermaid / echarts 补渲染（dangerouslySetInnerHTML 托管，需每张重跑）
  useEffect(() => {
    const dark = resolveTheme(appTheme) === 'dark'
    document.querySelectorAll('.slide-content').forEach((el) => {
      void renderMermaidBlocks(el as HTMLElement, dark)
      void renderEchartsBlocks(el as HTMLElement)
    })
  }, [current, slides, appTheme])

  const contentWidth = CONTENT_W[readLayout] ?? CONTENT_W.normal
  const dark = resolveTheme(appTheme) === 'dark'

  return (
    <div className="slide-mode preview-pane" style={{ '--slide-content-w': `${contentWidth}px`, '--read-font-size': `${readFontSize}px` } as React.CSSProperties}>
      <div ref={probeRef} className="slide-measure-probe" aria-hidden="true" />
      <div className="slide-stage">
        <div className="slide-canvas" ref={canvasRef} onClick={onCanvasClick}>
          <div className="slide-logo"><img src="/logo.svg" alt="" /></div>
          <div className="slide-watermark" aria-hidden="true">Via by 懒猫编辑器</div>
          <div className="slide-content-scaler" style={{ transform: `scale(${contentScale})` }}>
            <div
              ref={contentRef}
              className="slide-content read-article-body preview-doc"
              data-content-theme={contentTheme}
              data-theme={dark ? 'dark' : 'light'}
              style={{ ...(themed.vars as React.CSSProperties) }}
              dangerouslySetInnerHTML={{ __html: slideHtml(currentSlide) }}
            />
          </div>
          {previewVisible && nextSlide && (
            <button type="button" className="slide-preview-mini" onClick={(e) => { e.stopPropagation(); go(1) }} data-tip="下一张预览">
              <div className="slide-preview-mini-inner">
                <div className="slide-preview-mini-content read-article-body preview-doc"
                  data-content-theme={contentTheme} data-theme={dark ? 'dark' : 'light'}
                  dangerouslySetInnerHTML={{ __html: slideHtml(nextSlide) }} />
              </div>
            </button>
          )}
        </div>
        <div className="slide-page-indicator">{total ? `${current + 1} / ${total}` : '0 / 0'}</div>
      </div>
      <div className="slide-toolbar">
        <div className="slide-controls">
          <button className="slide-tool-btn" data-tip="布局宽度"
            onClick={() => setReadLayout(LAYOUTS[(LAYOUTS.indexOf(readLayout) + 1) % LAYOUTS.length])}>
            <span className="remix ri-layout-2-line"></span>
            <span>{LAYOUT_LABELS[readLayout]}</span>
          </button>
          <button className="slide-tool-btn" aria-label="缩小字体" data-tip="缩小字体"
            onClick={() => setReadFontSize(Math.max(MIN_FONT, readFontSize - 1))}>
            <span className="remix ri-subtract-line"></span>
          </button>
          <span className="slide-font-size-value">{readFontSize}</span>
          <button className="slide-tool-btn" aria-label="放大字体" data-tip="放大字体"
            onClick={() => setReadFontSize(Math.min(MAX_FONT, readFontSize + 1))}>
            <span className="remix ri-add-line"></span>
          </button>
        </div>
        <div className="slide-footer">
          <button className="slide-tool-btn" disabled={current <= 0} onClick={() => go(-1)} aria-label="上一页" data-tip="上一张">
            <span className="remix ri-arrow-up-line"></span>
            <span>上一张</span>
          </button>
          <span className="slide-footer-sep" aria-hidden="true" />
          <button className="slide-tool-btn" disabled={current >= maxIndex} onClick={() => go(1)} aria-label="下一页" data-tip="下一张">
            <span>下一张</span>
            <span className="remix ri-arrow-down-line"></span>
          </button>
        </div>
        <div className="slide-toolbar-right">
          <button className={`slide-tool-btn slide-preview-toggle${previewVisible ? ' active' : ''}`} onClick={() => setPreviewVisible((v) => !v)} aria-label="切换小窗预览" data-tip={previewVisible ? '隐藏预览' : '显示预览'}>
            <span className={`remix ${previewVisible ? 'ri-eye-line' : 'ri-eye-off-line'}`}></span>
          </button>
          <button className="slide-tool-btn slide-exit-btn" onClick={() => setAppMode('edit')} data-tip="编辑模式">
            <span className="remix ri-edit-line"></span>
            <span>编辑模式</span>
          </button>
        </div>
      </div>
    </div>
  )
}

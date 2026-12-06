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

/**
 * 幻灯片模式（#146）：按 H1/H2 标题分页的单屏演示，带 logo/水印/下一张 mini 预览。
 * 内容用原生 markdown HTML + 编辑器同款排版渲染，背景随内容主题（--doc-*）。
 */

const MIN_FONT = 16
const MAX_FONT = 44
const LAYOUT_LABELS: Record<string, string> = { narrow: '窄栏', normal: '标准', wide: '宽屏' }
const LAYOUTS = ['narrow', 'normal', 'wide'] as const
// 横屏版面：档位按宽屏取值，配合 .slide-content 的 width:100% 让内容随画布撑满。
const CONTENT_W: Record<string, number> = { narrow: 1100, normal: 1800, wide: 2600 }
// 小窗预览（#146 继续优化）：窗体 208×117，内容虚拟宽 480px，等比缩放完整显示下一页。
const MINI_W = 208
const MINI_H = 117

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

  const md = useMemo(() => {
    const docId = activeDocId || 'readme'
    return docsMd?.[docId] || getDocMd(docId) || ''
  }, [activeDocId, docsMd])

  // #152：幻灯片正文与编辑模式一致——直接用原生 markdown HTML（真实 h1/p/blockquote/
  // pre/table + data-line 供分页），不再走 ACKS 主题；排版由 slide-mode.css 的
  // .slide-content 编辑器同款规则承担，底色/配色随内容主题 --doc-*。
  const html = useMemo(() => {
    if (!md.trim()) return ''
    try {
      return mdToHtml(md, undefined, { lines: true }) || ''
    } catch {
      return ''
    }
  }, [md])

  const toc = useMemo(() => parseMdOutline(md), [md])

  const probeRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const miniContentRef = useRef<HTMLDivElement>(null)

  const [slides, setSlides] = useState<Slide[]>([])
  const [current, setCurrent] = useState(0)
  const [wrapperOpen, setWrapperOpen] = useState('')
  const [previewVisible, setPreviewVisible] = useState(false)
  const [contentScale, setContentScale] = useState(1)
  const [scrollable, setScrollable] = useState(false)
  // PPT 式 16:9 幻灯片画布尺寸（由舞台量测、按受限边等比算出），宽高比固定。
  const [frame, setFrame] = useState({ w: 0, h: 0 })
  const [miniScale, setMiniScale] = useState(0.5)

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

  // 溢出处理（#153）：为「每张字号统一」，不再按内容量逐页等比缩放（那样每张
  // 字号忽大忽小、观感不一致）。统一用 1:1 大字号呈现；内容超出画布则改为内部
  // 滚动兜底（1:1 无裁切）。字号 +/- 控件仍可整体缩放演示内容。
  useLayoutEffect(() => {
    const content = contentRef.current
    const canvas = canvasRef.current
    if (!content || !canvas || frame.w <= 0 || frame.h <= 0) { setContentScale(1); setScrollable(false); return }
    const cs = window.getComputedStyle(canvas)
    const padLeft = parseFloat(cs.paddingLeft) || 0
    const padRight = parseFloat(cs.paddingRight) || 0
    const padTop = parseFloat(cs.paddingTop) || 0
    const padBottom = parseFloat(cs.paddingBottom) || 0
    const availW = Math.max(0, frame.w - padLeft - padRight)
    const availH = Math.max(0, frame.h - padTop - padBottom)
    const needW = content.scrollWidth
    const needH = content.scrollHeight
    setContentScale(1)
    setScrollable(needH > availH + 1 || needW > availW + 1)
  }, [currentSlide, readFontSize, readLayout, frame])

  // PPT 式 16:9 画布：舞台尺寸变化时，按受限边算 16:9 宽高，铺满可视区域（居中留黑边）。
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const update = (): void => {
      const r = stage.getBoundingClientRect()
      const sw = r.width
      const sh = r.height
      if (sw <= 0 || sh <= 0) { setFrame({ w: 0, h: 0 }); return }
      // 16:9 铺满：以受限边为准，另一维按比例（宽屏比 16:9 更宽 → 限高；否则限宽）
      setFrame(sw / sh > 16 / 9
        ? { w: Math.round(sh * 16 / 9), h: Math.round(sh) }
        : { w: Math.round(sw), h: Math.round(sw * 9 / 16) })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [])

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

  // mermaid / echarts 补渲染（dangerouslySetInnerHTML 托管，需每张重跑；mini 预览同源补渲染）
  useEffect(() => {
    const dark = resolveTheme(appTheme) === 'dark'
    document.querySelectorAll('.slide-content, .slide-preview-mini-content').forEach((el) => {
      void renderMermaidBlocks(el as HTMLElement, dark)
      void renderEchartsBlocks(el as HTMLElement)
    })
  }, [current, slides, appTheme, previewVisible])

  // 小窗预览（#146 继续优化）：等比缩放到窗内，完整显示下一页所有内容（不裁切）。
  // 量测内容自然宽高（mini 虚拟宽度 480px、字号 11px），scale = min(窗宽/宽, 窗高/高)。
  useLayoutEffect(() => {
    const el = miniContentRef.current
    if (!el || !previewVisible) return
    const w = el.scrollWidth
    const h = el.scrollHeight
    if (w <= 0 || h <= 0) { setMiniScale(0.5); return }
    setMiniScale(Math.min(MINI_W / w, MINI_H / h))
  }, [nextSlide, previewVisible, current])

  const contentWidth = CONTENT_W[readLayout] ?? CONTENT_W.normal
  const dark = resolveTheme(appTheme) === 'dark'

  return (
    <div className="slide-mode preview-pane" style={{ '--slide-content-w': `${contentWidth}px`, '--read-font-size': `${readFontSize}px` } as React.CSSProperties}>
      <div ref={probeRef} className="slide-measure-probe" aria-hidden="true" />
      <div className="slide-stage" ref={stageRef}>
        <div className="slide-canvas" ref={canvasRef} onClick={onCanvasClick} style={{ width: frame.w || undefined, height: frame.h || undefined }}>
          <div className="slide-logo"><img src="/logo.svg" alt="" /></div>
          <div className="slide-watermark" aria-hidden="true">Via by 懒猫编辑器</div>
          <div className={`slide-content-scaler${scrollable ? ' is-scrollable' : ''}`} style={contentScale !== 1 ? { transform: `scale(${contentScale})` } : undefined}>
            <div
              ref={contentRef}
              className="slide-content"
              data-content-theme={contentTheme}
              data-theme={dark ? 'dark' : 'light'}
              dangerouslySetInnerHTML={{ __html: slideHtml(currentSlide) }}
            />
          </div>
          {!total && (
            <div className="slide-empty" aria-hidden="true">
              <span className="remix ri-file-list-3-line"></span>
              <p>这篇文档还没有可展示的内容</p>
            </div>
          )}
          {previewVisible && nextSlide && (
            <button type="button" className="slide-preview-mini" onClick={(e) => { e.stopPropagation(); go(1) }} data-tip="下一张预览">
              <div className="slide-preview-mini-inner" style={{ transform: `scale(${miniScale})` }}>
                <div ref={miniContentRef} className="slide-preview-mini-content"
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

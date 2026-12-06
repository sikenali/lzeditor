import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useEditorStore } from '../../store/editorStore'
import { getEditorFacade } from '../editor/facade/registry'
import { getOutlineJumper } from '../../utils/outlineJump'
import { parseMdOutline, resolveOutlineMd, type MdOutlineItem } from '../../utils/mdOutline'
import { getDocMd } from '../../utils/docSource'
import {
  OUTLINE_DEPTHS, currentSectionIndex, depthLabel, filterByDepth,
  rovingIndex, shownCurrent, type OutlineDepth,
} from '../../utils/outline'

/** 标题级别到徽标样式类：只有两级视觉差异，4/5/6 共用第三级。 */
function badgeClass(level: number): string {
  return `outline-badge${level === 1 ? ' l1' : level === 2 ? ' l2' : ' l3'}`
}

/** 缩进按层级查表，H1 也从同一基线起排（徽标左缘对齐列表内边距）。 */
function indentClass(level: number): string {
  return `outline-indent-${Math.min(6, Math.max(1, level))}`
}

/** 把内容区标题滚到可滚动祖先的顶部；找不到祖先时退回 scrollIntoView。 */
function scrollHeadingToTop(el: HTMLElement): void {
  let parent = el.parentElement
  while (parent) {
    const style = getComputedStyle(parent)
    if (/(auto|scroll)/.test(style.overflowY) && parent.scrollHeight > parent.clientHeight) {
      const top = el.getBoundingClientRect().top - parent.getBoundingClientRect().top + parent.scrollTop
      parent.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
      return
    }
    parent = parent.parentElement
  }
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/** 内容区里第 index 个标题（id 对不上时兜底，例如历史版本内容与当前大纲不同）。 */
function headingByIndex(index: number): HTMLElement | null {
  const heads = Array.from(document.querySelectorAll<HTMLElement>(
    '.style-read-acks h1,.style-read-acks h2,.style-read-acks h3,.style-read-acks h4,.style-read-acks h5,.style-read-acks h6,' +
    '.history-preview-doc h1,.history-preview-doc h2,.history-preview-doc h3,.history-preview-doc h4,.history-preview-doc h5,.history-preview-doc h6,' +
    '.read-article-body h1,.read-article-body h2,.read-article-body h3,.read-article-body h4,.read-article-body h5,.read-article-body h6',
  ))
  return heads[index] ?? null
}

export const SidebarOutline: React.FC<{ className?: string }> = ({ className }) => {
  const activeDocId = useEditorStore((s: any) => s.activeDocId)
  const docsMd = useEditorStore((s: any) => s.docsMd || {})
  const mdContent = useEditorStore((s: any) => s.mdContent || '')
  const cursorPosition = useEditorStore((s: any) => s.cursorPosition)
  const appMode = useEditorStore((s: any) => s.appMode)
  const activeTocId = useEditorStore((s: any) => s.activeTocId)
  const isContentMode = appMode === 'style' || appMode === 'slide' || appMode === 'history'
  const setShowOutline = useEditorStore((s: any) => s.setShowOutline)

  const [depth, setDepth] = useState<OutlineDepth>(0)
  /** 上次拿过焦点的那一项，Tab 回来还是它。 */
  const [focused, setFocused] = useState<number | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const depthGroupRef = useRef<HTMLDivElement>(null)
  // #159：层级分段控件的「滑块」指示器位置（left/width，相对 .outline-depth-group）。
  // 由 useLayoutEffect 在每次渲染后量取当前激活按钮的位置，切层级时滑块滑动过去。
  const [sliderPos, setSliderPos] = useState({ left: 0, width: 0 })
  useLayoutEffect(() => {
    const group = depthGroupRef.current
    if (!group) return
    const btns = Array.from(group.querySelectorAll<HTMLButtonElement>('button'))
    const active = btns[OUTLINE_DEPTHS.indexOf(depth)]
    if (!active) return
    // 滑块绝对定位相对分组 padding 盒（含 0.7px 边框），用 getBoundingClientRect
    // 精确量取并扣除左边框，保证滑块与激活按钮完全重合。
    const gRect = group.getBoundingClientRect()
    const bRect = active.getBoundingClientRect()
    const border = parseFloat(getComputedStyle(group).borderLeftWidth || '0')
    const next = { left: bRect.left - gRect.left - border, width: bRect.width }
    // 位置未变时返回旧引用，避免 setState 触发无限重渲染。
    setSliderPos(prev => (prev.left === next.left && prev.width === next.width ? prev : next))
  })

  // 大纲从 markdown 源文本解析：CM6 没有文档树，标题只能从 `#` 号推。
  // md 源走 resolveOutlineMd 兜底链（docsMd → mdContent → getDocMd 源码），
  // 避免首开 docsMd/mdContent 均空时大纲显示「暂无标题」（编辑器已借 getDocMd 显示内容）。
  const md = resolveOutlineMd(activeDocId || 'readme', docsMd, mdContent, getDocMd)
  const items = useMemo(() => parseMdOutline(md), [md])
  const entries = useMemo(() => filterByDepth(items, depth), [items, depth])

  // 当前节：内容模式（阅读/样式）从 store activeTocId 反查；编辑模式 = 最后一个不晚于光标行的标题。
  // 深度过滤只显示上级可见项
  const current = useMemo(() => {
    if (isContentMode) {
      if (!activeTocId) return -1
      return items.findIndex(i => i.id === activeTocId)
    }
    return currentSectionIndex(items, cursorPosition?.line ?? 1)
  }, [isContentMode, activeTocId, items, cursorPosition])
  const shownIndex = useMemo(() => shownCurrent(entries, current), [entries, current])
  /** 唯一的 tab 停点：上次焦点，否则当前项。 */
  const stop = Math.min(focused ?? shownIndex ?? 0, entries.length - 1)

  // 光标或预览换节时，当前项留在视口内
  useEffect(() => {
    if (shownIndex === null) return
    const btns = listRef.current?.querySelectorAll<HTMLButtonElement>('.outline-jump-btn')
    btns?.[shownIndex]?.scrollIntoView({ block: 'nearest' })
  }, [shownIndex])

  const handleJump = useCallback((item: MdOutlineItem, position: number) => {
    // 内容模式：先经注册表（阅读/排版的分页/章节跳转需要它），注册表缺失或目标找不到时
    // 直接按标题 id/序号滚动内容区，避免排版/历史模式因为 jumper 没接上而点了没反应。
    if (isContentMode) {
      const index = items.indexOf(item)
      // 优化 #81：排版模式也走 jumper（useScrollSpy.scrollTo），它在程序滚动期间
      // 抑制 computeActive，避免滚动落点反推的 active 覆盖点击目标，导致再点大纲「无反应」。
      if (appMode === 'slide' || appMode === 'style') {
        const jumper = getOutlineJumper()
        if (jumper) {
          jumper(item.id, index)
          // 目标章节和当前张在同一屏时 slides 不变，SlideMode 的翻页 effect
          // 不会重算 activeTocId；点击后立即写一次，保证大纲高亮跟随。
          useEditorStore.getState().setActiveTocId(item.id)
          return
        }
      }
      const target = (document.getElementById(item.id) as HTMLElement | null) || headingByIndex(index)
      if (!target) return
      scrollHeadingToTop(target)
      useEditorStore.getState().setActiveTocId(item.id)
      return
    }
    // yeli 无 goto：选中目标标题源码区间并聚焦；facade.focus() 会定位到该块
    // 并 scrollIntoView（A2 大纲跳转滚动跟随），不再依赖编辑层随选区跟随。
    const facade = getEditorFacade()
    if (!facade) return
    facade.setSelection(item.pos, item.pos + item.text.length)
    facade.focus()
    // 点击后同步当前节：Milkdown 不回报 cursorPosition，这里直接写 store，
    // 大纲 active 高亮随点击立即切换（优化 #3）。右侧预览栏订阅同一个
    // activeTocId，会滚到对应标题（编辑模式大纲点击跟随）。
    useEditorStore.getState().setCursorPosition({ line: item.line, column: 1 })
    useEditorStore.getState().setActiveTocId(item.id)
    // 点击后让该项滚入视口并保持 current 高亮：即使光标未跨节（shownIndex 不变，
    // 上面的 shownIndex effect 不触发），点击的项也要留在大纲视口内。
    const btns = listRef.current?.querySelectorAll<HTMLButtonElement>('.outline-jump-btn')
    btns?.[position]?.scrollIntoView({ block: 'nearest' })
  }, [isContentMode, appMode, items])

  /** 方向键在列表里走焦点，Home/End 跳首尾，Return/Space 打开（原生 button 自带）。 */
  const onListKeyDown = useCallback((e: React.KeyboardEvent<HTMLUListElement>) => {
    const btns = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('.outline-jump-btn') ?? [])
    const index = btns.indexOf(document.activeElement as HTMLButtonElement)
    const next = rovingIndex(e.key, index < 0 ? 0 : index, btns.length)
    if (next === null) return
    e.preventDefault()
    btns[next]?.focus()
  }, [])

  /** 层级单选组：方向键移焦并直接选中，选中项始终是唯一的 tab 停点。 */
  const onDepthKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const btns = Array.from(depthGroupRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])
    const index = btns.indexOf(document.activeElement as HTMLButtonElement)
    const next = rovingIndex(e.key, index < 0 ? 0 : index, btns.length)
    if (next === null) return
    e.preventDefault()
    btns[next]?.focus()
    btns[next]?.click()
  }, [])

  return (
    <div className={`sidebar-outline${className ? ` ${className}` : ''}`}>
      <div className="sidebar-header">
        <span className="remix sidebar-header-icon ri-list-unordered"></span>
        <span className="sidebar-header-title">大纲</span>
        <button className="sidebar-close-btn" onClick={() => setShowOutline(false)}>
          <span className="remix ri-close-line"></span>
        </button>
      </div>
      <div className="sidebar-scroll">
        {items.length === 0 ? (
          <div className="sidebar-empty">
            <span className="remix ri-article-line"></span>
            <span>暂无标题，以 # 开头的一行会出现在这里</span>
          </div>
        ) : (
          <ul ref={listRef} className="outline-list" onKeyDown={onListKeyDown}>
            {entries.map((entry, position) => {
              const isCurrent = position === shownIndex
              return (
                <li key={entry.heading.id} className={indentClass(entry.heading.level)}>
                  <button
                    type="button"
                    className={`outline-jump-btn${isCurrent ? ' current' : ''}`}
                    data-level={entry.heading.level}
                    data-line={entry.heading.line}
                    aria-current={isCurrent ? 'location' : undefined}
                    tabIndex={position === stop ? 0 : -1}
                    onFocus={() => setFocused(position)}
                    onClick={() => handleJump(entry.heading, position)}
                  >
                    <span className={badgeClass(entry.heading.level)}>H{entry.heading.level}</span>
                    <span className="outline-text">{entry.heading.text}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {items.length > 0 && (
        <div className="outline-footer">
          <span className="outline-footer-label" aria-hidden="true"><span className="remix ri-filter-line"></span>层级</span>
          <div ref={depthGroupRef} role="radiogroup" aria-label="层级" className="outline-depth-group" tabIndex={-1} onKeyDown={onDepthKeyDown}>
            {sliderPos.width > 0 && (
              <span
                className="outline-depth-slider"
                style={{ left: sliderPos.left, width: sliderPos.width }}
                aria-hidden="true"
              />
            )}
            {OUTLINE_DEPTHS.map(d => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={depth === d}
                tabIndex={depth === d ? 0 : -1}
                className={`outline-depth-btn${depth === d ? ' active' : ''}`}
                onClick={() => setDepth(d)}
              >
                {depthLabel(d)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

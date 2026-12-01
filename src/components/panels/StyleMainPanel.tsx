import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react'
import { mdToHtml } from '../../utils/mdToHtml'
import { parseMdOutline } from '../../utils/mdOutline'
import { registerOutlineJumper, clearOutlineJumper } from '../../utils/outlineJump'
import { useEditorStore } from '../../store/editorStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useStyleModeStore } from '../../store/styleModeStore'
import { TYPOGRAPHY_THEMES } from '../../styles/typography-themes'
import { getAcksTheme, ACKS_THEME_IDS, renderAcksArticle } from '../../styles/acks-themes'
import { acksThemeCardMeta, DEFAULT_TYPOGRAPHY_THEME } from '../../styles/acks-mapping'
import { useScrollSpy } from '../../hooks/useScrollSpy'
import { getDocMd } from '../../utils/docSource'
import { copyRichText } from '../../clipboard'
import { ExportDialog } from './ExportDialog'
import { DevicePreviewBar } from './DevicePreviewBar'
import { DeviceFrame } from './DeviceFrame'
import { WechatThemePanel } from './WechatThemePanel'

// 样式模式预览用的示例文章：含标题/段落/加粗/行内代码/引用/图片/有序无序列表/代码块/表格/荧光笔/分割线，
// 让「自由组合」里每个 token 控件都有可作用的对象，点击即在预览中生效（不改用户正文；复制/导出仍用正文）。
const PREVIEW_SAMPLE_MD = `---

# 公众号排版演示

这是一段正文，用于预览主题的配色、字体与排版效果。**加粗强调**与 \`行内代码\` 会随主题变化。

## 二级标题示例

> 引用块：排版是最后一步，不是第一步。先把话写清楚，再让它看起来舒服。

<img src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzNjAiIGhlaWdodD0iMjAwIj48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9ImciIHgxPSIwIiB5MT0iMCIgeDI9IjEiIHkyPSIxIj48c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiM4YWI0ZjgiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiNmNmE1YzAiLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0iMzYwIiBoZWlnaHQ9IjIwMCIgZmlsbD0idXJsKCNnKSIvPjx0ZXh0IHg9IjE4MCIgeT0iMTA4IiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSIyMiIgZmlsbD0iI2ZmZmZmZiIgdGV4dC1hbmNob3I9Im1pZGRsZSI+6YWN5Zu+56S65L6LPC90ZXh0Pjwvc3ZnPg==" alt="配图示例">

### 三级标题

有序步骤：

1. 第一步：先把想法写下来
2. 第二步：把流程拆成三步
3. 第三步：给格式定几条规矩

- 要点一
- 要点二

代码块示例：

\`\`\`js
function hello() {
  return 'world'
}
\`\`\`

| 项目 | 说明 |
| --- | --- |
| 标题 | 二级标题样式 |
| 正文 | 正文配色 |

这里有<mark>荧光笔高亮</mark>文字，用于预览荧光笔底色。

---
`

export const StyleMainPanel: React.FC = () => {
  const mdContent = useEditorStore((s: any) => s.mdContent || '')
  const docsMd = useEditorStore((s: any) => s.docsMd || {})
  const activeDocId = useEditorStore((s) => s.activeDocId)
  const typographyTheme = useSettingsStore((s) => s.typographyTheme)
  const setAppMode = useEditorStore((s) => s.setAppMode)
  const updateSetting = useSettingsStore(s => s.updateSetting)
  const activeTocId = useEditorStore((s) => s.activeTocId)
  const setActiveTocId = useEditorStore((s) => s.setActiveTocId)

  // 3 段式布局状态（styleModeStore）：左卡栏显隐、公众号主题浮层开关、主题覆盖
  const cardVisible = useStyleModeStore((s) => s.cardVisible)
  const setCardVisible = useStyleModeStore((s) => s.setCardVisible)
  const toggleWechatTheme = useStyleModeStore((s) => s.toggleWechatTheme)
  const themeOverrides = useStyleModeStore((s) => s.themeOverrides)

  const bodyRef = useRef<HTMLElement>(null!)
  const articleBodyRef = useRef<HTMLDivElement>(null)
  // 主题卡片按钮 ref 映射：上一/下一切主题后 scrollIntoView 选中的卡
  const cardButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  // 滚动容器必须进 state：ref.current 在首帧是 null，直接传给 useScrollSpy 会让
  // scrollTo 永远拿不到容器（点大纲章节无反应）。挂载后补一次。
  const [scrollContainer, setScrollContainer] = useState<HTMLElement | null>(null)
  useEffect(() => {
    setScrollContainer(bodyRef.current)
  }, [])
  const [activeStyle, setActiveStyle] = useState(typographyTheme || DEFAULT_TYPOGRAPHY_THEME)
  const [exportOpen, setExportOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [styleMenuOpen, setStyleMenuOpen] = useState(false)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => { if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current) }
  }, [])

  const handleCopyWechat = async () => {
    if (!renderedHtml) return
    const ok = await copyRichText(renderedHtml)
    if (ok) {
      setCopied(true)
      copiedTimerRef.current = setTimeout(() => setCopied(false), 2000)
    }
  }

  // ── Chapter navigation ──
  interface Chapter { id: string; text: string; level: number }
  const [chapters, setChapters] = useState<Chapter[]>([])
  const chaptersRef = useRef<Chapter[]>([])
  chaptersRef.current = chapters
  const chapterItems = useMemo(
    () => chapters.map(c => ({ id: c.id, text: c.text, el: document.getElementById(c.id) })),
    [chapters]
  )
  const { scrollTo: scrollToChapter } = useScrollSpy({
    items: chapterItems,
    activeId: activeTocId,
    setActiveId: setActiveTocId,
    container: scrollContainer,
  })

  const handlePrevChapter = useCallback(() => {
    const items = chaptersRef.current
    const active = items.find(c => c.id === activeTocId)
    const idx = active ? items.indexOf(active) : -1
    if (idx > 0) scrollToChapter(items[idx - 1].id)
  }, [activeTocId, scrollToChapter])

  const handleNextChapter = useCallback(() => {
    const items = chaptersRef.current
    const active = items.find(c => c.id === activeTocId)
    const idx = active ? items.indexOf(active) : -1
    if (idx >= 0 && idx < items.length - 1) scrollToChapter(items[idx + 1].id)
  }, [activeTocId, scrollToChapter])

  const effectiveMd = useMemo(() => {
    if (mdContent) return mdContent
    if (docsMd[activeDocId || 'readme']) return docsMd[activeDocId || 'readme']
    return getDocMd(activeDocId || 'readme')
  }, [activeDocId, mdContent, docsMd])

  // 用户正文（仅用于复制/导出，保持基础预设主题）
  const renderedHtml = useMemo(() => {
    if (!effectiveMd) return ''
    try { return mdToHtml(effectiveMd) } catch { return effectiveMd }
  }, [effectiveMd])

  // 预览示例文章（用于样式模式预览；含全部元素类型，使每个 token 控件点击都能在预览中即时生效）
  const previewHtml = useMemo(() => {
    try { return mdToHtml(PREVIEW_SAMPLE_MD, 'gfm') } catch { return PREVIEW_SAMPLE_MD }
  }, [])

  // ── Extract chapters from the PREVIEW sample outline ──
  // 预览渲染的是示例文章，章节导航/滚动同步按示例文章的标题定位（与预览 DOM 一致）。
  const outlineItems = useMemo(() => parseMdOutline(PREVIEW_SAMPLE_MD), [])
  useEffect(() => {
    setChapters(outlineItems.map(item => ({ id: item.id, text: item.text, level: item.level })))
  }, [outlineItems])

  // 统一大纲面板的跳转回调：ref 持有最新 scrollToChapter，挂载注册一次、卸载清理。
  // scrollToChapter 内部按 id 直取 DOM、直接置 activeTocId 并抑制滚动期间覆盖，落点不再影响高亮。
  const jumperRef = useRef<(id: string) => void>(() => {})
  jumperRef.current = (id) => {
    scrollToChapter(id)
  }
  useEffect(() => {
    registerOutlineJumper((id) => jumperRef.current(id))
    return () => clearOutlineJumper()
  }, [])

  // 正文由 ACKS 渲染器接管：依赖 effectiveMd/activeStyle。renderedHtml 与旧 `.read-article-body` 用同一份
  // mdToHtml 输出，其 heading id（parseMdOutline 依赖）经 doc.innerHTML 包裹后保留，大纲/章节跳转不受影响。
  useEffect(() => {
    const el = articleBodyRef.current
    if (!el) return
    if (!previewHtml || !previewHtml.trim()) {
      el.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:60px 16px;">暂无内容，请先编辑文档</p>'
      return
    }
    // 预览渲染示例文章（含所有元素类型）；themeOverrides 变化即时重渲染，使「自由组合」每个控件都在预览中生效。
    renderAcksArticle(el, previewHtml, activeStyle, themeOverrides)
  }, [activeStyle, previewHtml, themeOverrides])

  const activeStyleData = TYPOGRAPHY_THEMES.find(t => t.id === activeStyle) ?? TYPOGRAPHY_THEMES[0]
  // 标签必须来自 ACKS 主题目录（activeStyle 是 ACKS id）。旧代码用
  // TYPOGRAPHY_THEMES 的兜底项，遇到目录里没有的 id 时会一直显示第一项
  // （金色 · 经典），看起来「不随选择变化」。
  const activeAcks = getAcksTheme(activeStyle)
  const activeStyleName = activeAcks?.name ?? activeStyleData?.name ?? activeStyle

  const pickStyle = (id: string) => {
    setActiveStyle(id)
    updateSetting('typographyTheme', id)
    // 切基础主题时清空主题浮层的覆盖，避免覆盖泄漏到新主题
    useStyleModeStore.getState().resetOverrides()
  }

  // 上一/下一（主题）：在 ACKS_THEME_IDS 中前后移动，选中卡平滑滚动进视口
  const scrollCardIntoView = (id: string) => {
    cardButtonRefs.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
  const handlePrevTheme = () => {
    const i = ACKS_THEME_IDS.indexOf(activeStyle)
    if (i > 0) {
      const next = ACKS_THEME_IDS[i - 1]
      pickStyle(next)
      scrollCardIntoView(next)
    }
  }
  const handleNextTheme = () => {
    const i = ACKS_THEME_IDS.indexOf(activeStyle)
    if (i >= 0 && i < ACKS_THEME_IDS.length - 1) {
      const next = ACKS_THEME_IDS[i + 1]
      pickStyle(next)
      scrollCardIntoView(next)
    }
  }

  const handleFullscreen = () => {
    const el = document.documentElement
    if (!el.requestFullscreen) return
    if (!document.fullscreenElement) el.requestFullscreen()
    else document.exitFullscreen()
  }

  const handleScrollTop = () => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <div className="style-main-panel">
        {/* ── 左：竖向主题卡栏（全量 43 卡，无分页；底部 上一/下一 主题按钮）── */}
        <div className={`style-cards-wrapper${cardVisible ? '' : ' preview-collapsed'}`}>
          <div className="style-cards-inner">
            <div className="style-cards">
              {ACKS_THEME_IDS.map(id => {
                const t = getAcksTheme(id)!
                const meta = acksThemeCardMeta(t)
                const active = id === activeStyle
                return (
                  <button
                    key={id}
                    ref={el => { if (el) cardButtonRefs.current.set(id, el); else cardButtonRefs.current.delete(id) }}
                    className={`style-card${active ? ' active' : ''}`}
                    onClick={() => pickStyle(id)}
                  >
                    <div
                      className="style-card-thumb"
                      style={{
                        borderColor: active ? meta.color : 'rgba(204,204,204,1)',
                        background: meta.bg,
                      }}
                    >
                      <div
                        className="style-card-preview"
                        data-typography-theme={id}
                        style={{ fontSize: 5, lineHeight: 1.4, color: meta.text, padding: '2px 3px' }}
                      >
                        <div style={{ fontSize: 6, fontWeight: 600, color: meta.color, marginBottom: 1 }}>{meta.name}</div>
                        <div style={{ fontSize: 4.5, color: 'rgba(128,128,128,0.7)', borderBottom: `1px solid ${meta.color}33`, paddingBottom: 1, marginBottom: 1 }}>二级标题装饰</div>
                        <div style={{ fontSize: 4.5, color: 'rgba(80,80,80,0.8)' }}>正文文字样例·<code style={{ background: `${meta.color}18`, color: meta.color, padding: '0 2px', borderRadius: 1, fontSize: 4 }}>代码</code></div>
                        <div style={{ fontSize: 4.5, color: 'rgba(80,80,80,0.6)', marginTop: 1 }}>引用文字样例</div>
                      </div>
                    </div>
                    <div className="style-card-name" style={active ? { color: meta.color } : undefined}>
                      {meta.name}
                    </div>
                  </button>
                )
              })}
            </div>
            <div className="style-cards-nav">
              <button
                className="theme-nav-btn"
                title="上一主题"
                disabled={ACKS_THEME_IDS.indexOf(activeStyle) <= 0}
                onClick={handlePrevTheme}
              >
                <span className="remix ri-arrow-up-s-line" />
              </button>
              <button
                className="theme-nav-btn"
                title="下一主题"
                disabled={activeStyle === ACKS_THEME_IDS[ACKS_THEME_IDS.length - 1]}
                onClick={handleNextTheme}
              >
                <span className="remix ri-arrow-down-s-line" />
              </button>
            </div>
          </div>
        </div>

        {/* ── 中/右：阅读区（真机预览）＋ 底部样式面板 ── */}
        <div className="style-main-col">
          <div className="read-mode-body">
            {/* 常驻预览头部：平台标签 + 适配比例（无关闭控件） */}
            <DevicePreviewBar />
            {/* 设备外框宿主：确定高度（flex:1），.device-frame{height:100%} 由此充满；
                框内 .style-read-scroll 即滚动容器（bodyRef 透传给 DeviceFrame） */}
            <div className="device-frame-host">
              <DeviceFrame scrollRef={bodyRef}>
                <div className="style-read-article">
                  <div ref={articleBodyRef} className="style-read-acks" />
                </div>
              </DeviceFrame>
            </div>
          </div>
          <div className="style-panel">
            <div className="style-panel-inner">
              {/* 章节导航按钮：随左卡栏显隐（cardVisible），排于工具栏之上 */}
              {cardVisible && (
                <div className="main-nav-float">
                  <button className="nav-float-btn" title="上一章" onClick={handlePrevChapter}>
                    <span className="remix ri-arrow-left-s-line"></span>
                  </button>
                  <button className="nav-float-btn" title="下一章" onClick={handleNextChapter}>
                    <span className="remix ri-arrow-right-s-line"></span>
                  </button>
                  <button className="nav-float-btn" title="回到顶部" onClick={handleScrollTop}>
                    <span className="remix ri-arrow-up-s-line"></span>
                  </button>
                  <button className="nav-float-btn" title="全屏" onClick={handleFullscreen}>
                    <span className="remix ri-fullscreen-line"></span>
                  </button>
                </div>
              )}

              {/* Toolbar */}
              <div className="style-toolbar">
                <div className="style-label-group">
                  <span className="style-label-text">文档样式:</span>
                  <div className="style-select-wrap">
                    <button className="style-select-btn" onClick={() => setStyleMenuOpen(v => !v)}>
                      <span>{activeStyleName}</span>
                    </button>
                    {styleMenuOpen && (
                      <>
                        <div className="style-select-backdrop" onClick={() => setStyleMenuOpen(false)} />
                        <div className="style-select-menu">
                          {TYPOGRAPHY_THEMES.map(t => (
                            <button
                              key={t.id}
                              className={`style-select-item${t.id === activeStyle ? ' active' : ''}`}
                              onClick={() => { pickStyle(t.id); setStyleMenuOpen(false) }}
                            >
                              <span className="style-select-dot" style={{ background: t.color }} />
                              <span>{t.name}</span>
                              {t.id === activeStyle && <span className="remix ri-check-line style-select-check"></span>}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <button className="style-action-btn" title={cardVisible ? '隐藏卡栏' : '显示卡栏'} onClick={() => setCardVisible(!cardVisible)}>
                  <span className={`remix ${cardVisible ? 'ri-eye-off-line' : 'ri-eye-line'}`}></span>
                  <span>{cardVisible ? '隐藏' : '显示'}</span>
                </button>
                <button className="style-action-btn" title="导出样式" onClick={() => setExportOpen(true)}>
                  <span className="remix ri-download-2-line"></span>
                  <span>导出</span>
                </button>
                <button className="style-action-btn" onClick={() => setAppMode('edit')} title="关闭">
                  <span className="remix ri-close-line"></span>
                  <span>关闭</span>
                </button>
                {/* 公众号复制按钮（基础主题富文本）＋ 新增「主题」按钮（开公众号主题定制浮层） */}
                <button className="sidebar-wechat-btn" onClick={handleCopyWechat} title="一键复制为公众号可用富文本">
                  <span className={`remix ${copied ? 'ri-check-line' : 'ri-wechat-fill'}`}></span>
                  {copied ? '已复制' : '公众号'}
                </button>
                <button className="sidebar-wechat-btn" onClick={() => toggleWechatTheme()} title="自定义公众号主题（浮层）">
                  <span className="remix ri-palette-line"></span>
                  <span>主题</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      {exportOpen && <ExportDialog onClose={() => setExportOpen(false)} styleId={activeStyle} />}
      {/* 右侧公众号主题定制浮层（Task 5）：未打开时渲染 null */}
      <WechatThemePanel onPickStyle={pickStyle} />
    </>
  )
}

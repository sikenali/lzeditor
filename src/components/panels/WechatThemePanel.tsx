import React, { useState } from 'react'
import { useStyleModeStore } from '../../store/styleModeStore'
import {
  QUOTE_STYLE_OPTIONS,
  HEADING_STYLE_OPTIONS,
  EMPHASIS_OPTIONS,
  HIGHLIGHT_OPTIONS,
  DIVIDER_STYLE_OPTIONS,
  CODE_BLOCK_OPTIONS,
  RADIUS_OPTIONS,
  THEME_COLOR_PALETTE,
  BG_MODE_OPTIONS,
  randomOverrides,
} from '../../styles/acks-overrides'
import { ACKS_THEME_IDS, getAcksTheme } from '../../styles/acks-themes'
import { acksThemeCardMeta } from '../../styles/acks-mapping'
import '../../styles/wechat-theme.css'

type TabKey = 'preset' | 'free' | 'favorite' | 'fine'
type SectionKey = 'color' | 'text' | 'element'

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'preset', label: '预设主题' },
  { key: 'free', label: '自由组合' },
  { key: 'favorite', label: '我的收藏' },
  { key: 'fine', label: '排版微调' },
]

/** 单个可点选项块（chips/swatches 的公共外观） */
const Chip: React.FC<{
  active?: boolean
  onClick: () => void
  title?: string
  swatch?: string
  children?: React.ReactNode
}> = ({ active, onClick, title, swatch, children }) => (
  <button
    type="button"
    className={`wechat-theme-chip${active ? ' active' : ''}`}
    title={title}
    onClick={onClick}
  >
    {swatch !== undefined && <span className="wechat-theme-chip-swatch" style={{ background: swatch }} />}
    {children}
  </button>
)

/** 控件行：头部（左侧标签 + 右侧说明）+ 下方选项组（网格/色板） */
const ControlRow: React.FC<{ label: string; children: React.ReactNode; hint?: string; swatchGrid?: boolean }> = ({
  label,
  children,
  hint,
  swatchGrid,
}) => (
  <div className="wechat-theme-ctl-row">
    <div className="wechat-theme-ctl-head">
      <span className="wechat-theme-ctl-label">{label}</span>
      {hint && <span className="wechat-theme-ctl-hint">{hint}</span>}
    </div>
    <div className={`wechat-theme-ctl-opts${swatchGrid ? ' wechat-theme-opts--swatch' : ''}`}>{children}</div>
  </div>
)

/** 手风琴分区（参考图 2：分区标题 + 发丝线，可点标题折叠） */
const AccordionSection: React.FC<{
  title: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}> = ({ title, open, onToggle, children }) => (
  <div className={`wechat-theme-accordion-item${open ? ' open' : ''}`}>
    <button type="button" className="wechat-theme-accordion-head" onClick={onToggle}>
      <span className="wechat-theme-accordion-title">{title}</span>
      <span className="wechat-theme-accordion-rule" />
    </button>
    {open && <div className="wechat-theme-accordion-body">{children}</div>}
  </div>
)

export const WechatThemePanel: React.FC<{ onPickStyle?: (id: string) => void }> = ({ onPickStyle }) => {
  const wechatThemeOpen = useStyleModeStore((s) => s.wechatThemeOpen)
  const themeOverrides = useStyleModeStore((s) => s.themeOverrides)
  const setThemeOverrides = useStyleModeStore((s) => s.setThemeOverrides)
  const resetOverrides = useStyleModeStore((s) => s.resetOverrides)
  const setWechatThemeOpen = useStyleModeStore((s) => s.setWechatThemeOpen)

  const [tab, setTab] = useState<TabKey>('preset')
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({ color: true, text: true, element: true })
  const [favoriteToast, setFavoriteToast] = useState(false)
  // 图片样式：参考图 2 的「常规图注/拍立得」为可选项；引擎暂无 imageStyle token，故仅本地视觉态（不接实时渲染）
  const [imageStyle, setImageStyle] = useState<'normal' | 'polaroid'>('normal')

  if (!wechatThemeOpen) return null

  const toggleSection = (key: SectionKey) => setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))

  // ── 控件改覆盖：只改自己字段，spread 保留其它 override ──
  const patchOverride = (patch: Parameters<typeof setThemeOverrides>[0]) => {
    setThemeOverrides({ ...themeOverrides, ...patch })
  }

  const applyHeadingOption = (opt: (typeof HEADING_STYLE_OPTIONS)[number]) => {
    const patch: Partial<typeof themeOverrides> = {}
    if (opt.h1Style) patch.h1Style = opt.h1Style
    if (opt.headingMark) patch.headingMark = opt.headingMark
    patchOverride(patch)
  }

  const handleRandom = () => setThemeOverrides(randomOverrides())
  const handleDefault = () => resetOverrides()
  const handleFavorite = () => {
    setFavoriteToast(true)
    window.setTimeout(() => setFavoriteToast(false), 1600)
  }
  const handleDone = () => setWechatThemeOpen(false)

  return (
    <aside className="wechat-theme-panel">
      {/* 头部：标题 + 徽标 + 关闭 */}
      <div className="wechat-theme-header">
        <div className="wechat-theme-title">
          <span className="remix ri-palette-line" />
          <span>主题</span>
          <span className="wechat-theme-badge">自定义组合</span>
        </div>
        <button type="button" className="wechat-theme-close" title="关闭" onClick={() => setWechatThemeOpen(false)}>
          <span className="remix ri-close-line" />
        </button>
      </div>

      {/* 标签页 */}
      <div className="wechat-theme-tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`wechat-theme-tab${tab === t.key ? ' active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 内容区 */}
      <div className="wechat-theme-content">
        {tab === 'preset' && (
          <div className="wechat-theme-grid">
            {ACKS_THEME_IDS.map((id) => {
              const meta = acksThemeCardMeta(getAcksTheme(id)!)
              return (
                <button
                  key={id}
                  type="button"
                  className="wechat-theme-card"
                  title={meta.name}
                  onClick={() => {
                    onPickStyle?.(id)
                    resetOverrides()
                  }}
                >
                  <div
                    className="wechat-theme-card-thumb"
                    style={{ borderColor: 'rgba(204,204,204,1)', background: meta.bg }}
                  >
                    <div
                      className="wechat-theme-card-preview"
                      style={{ fontSize: 5, lineHeight: 1.4, color: meta.text, padding: '2px 3px' }}
                    >
                      <div style={{ fontSize: 6, fontWeight: 600, color: meta.color, marginBottom: 1 }}>{meta.name}</div>
                      <div style={{ fontSize: 4.5, color: 'rgba(128,128,128,0.7)', borderBottom: `1px solid ${meta.color}33`, paddingBottom: 1, marginBottom: 1 }}>
                        二级标题装饰
                      </div>
                      <div style={{ fontSize: 4.5, color: 'rgba(80,80,80,0.8)' }}>正文文字样例</div>
                    </div>
                  </div>
                  <div className="wechat-theme-card-name">{meta.name}</div>
                </button>
              )
            })}
          </div>
        )}

        {tab === 'free' && (
          <div className="wechat-theme-accordion">
            {/* ── 配色 ── */}
            <AccordionSection title="配色" open={openSections.color} onToggle={() => toggleSection('color')}>
              <ControlRow label="主题色" hint="标题与强调" swatchGrid>
                {THEME_COLOR_PALETTE.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`wechat-theme-swatch${themeOverrides.accent === color ? ' active' : ''}`}
                    style={{ background: color }}
                    title={color}
                    aria-label={color}
                    onClick={() => patchOverride({ accent: color })}
                  />
                ))}
                <button type="button" className="wechat-theme-swatch wechat-theme-swatch--add" title="自定义颜色（暂未开放）" onClick={() => { /* 占位 */ }}>
                  <span className="remix ri-add-line" />
                </button>
              </ControlRow>
              <ControlRow label="底色" hint="整体明暗">
                {BG_MODE_OPTIONS.map((opt) => (
                  <Chip key={opt.id} swatch={opt.bg} active={themeOverrides.bg === opt.bg} onClick={() => patchOverride({ bg: opt.bg })}>
                    {opt.id === 'light' ? '浅色' : opt.id === 'paper' ? '纸感' : '深色'}
                  </Chip>
                ))}
              </ControlRow>
            </AccordionSection>

            {/* ── 文字 ── */}
            <AccordionSection title="文字" open={openSections.text} onToggle={() => toggleSection('text')}>
              <ControlRow label="标题样式" hint="二级标题">
                {HEADING_STYLE_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.id}
                    active={themeOverrides.h1Style === opt.h1Style && themeOverrides.headingMark === opt.headingMark}
                    onClick={() => applyHeadingOption(opt)}
                  >
                    {opt.label}
                  </Chip>
                ))}
              </ControlRow>
              <ControlRow label="加粗颜色" hint="正文强调">
                {EMPHASIS_OPTIONS.map((opt) => (
                  <Chip key={opt.id} active={themeOverrides.emphasis === opt.id} onClick={() => patchOverride({ emphasis: opt.id })}>
                    {opt.label}
                  </Chip>
                ))}
              </ControlRow>
              <ControlRow label="荧光笔" hint="加粗词底色">
                {HIGHLIGHT_OPTIONS.map((opt) => (
                  <Chip key={opt.id} swatch={opt.markBg} active={themeOverrides.markBg === opt.markBg} onClick={() => patchOverride({ markBg: opt.markBg })}>
                    {opt.label}
                  </Chip>
                ))}
              </ControlRow>
            </AccordionSection>

            {/* ── 元素 ── */}
            <AccordionSection title="元素" open={openSections.element} onToggle={() => toggleSection('element')}>
              <ControlRow label="引用块">
                {QUOTE_STYLE_OPTIONS.map((opt) => (
                  <Chip key={opt.id} active={themeOverrides.quoteStyle === opt.id} onClick={() => patchOverride({ quoteStyle: opt.id })}>
                    {opt.label}
                  </Chip>
                ))}
              </ControlRow>
              <ControlRow label="图片">
                <Chip active={imageStyle === 'normal'} onClick={() => setImageStyle('normal')}>常规图注</Chip>
                <Chip active={imageStyle === 'polaroid'} onClick={() => setImageStyle('polaroid')}>拍立得</Chip>
              </ControlRow>
              <ControlRow label="分割线">
                {DIVIDER_STYLE_OPTIONS.map((opt) => (
                  <Chip key={opt.id} active={themeOverrides.dividerStyle === opt.id} onClick={() => patchOverride({ dividerStyle: opt.id })}>
                    {opt.label}
                  </Chip>
                ))}
              </ControlRow>
              <ControlRow label="代码块">
                {CODE_BLOCK_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.id}
                    swatch={opt.codeBlockBg}
                    active={themeOverrides.codeBlockBg === opt.codeBlockBg}
                    onClick={() => patchOverride({ codeBlockBg: opt.codeBlockBg, codeBlockText: opt.codeBlockText })}
                  >
                    {opt.id === 'light' ? '浅色' : '深色'}
                  </Chip>
                ))}
              </ControlRow>
              <ControlRow label="圆角" hint="图片 / 卡片">
                {RADIUS_OPTIONS.map((r) => (
                  <Chip key={r} active={themeOverrides.radius === r} onClick={() => patchOverride({ radius: r })}>
                    {r}px
                  </Chip>
                ))}
              </ControlRow>
            </AccordionSection>
          </div>
        )}

        {tab === 'favorite' && (
          <div className="wechat-theme-empty">
            <span className="remix ri-star-line" />
            <p>还没有收藏的主题<br />收藏功能暂未开放</p>
          </div>
        )}

        {tab === 'fine' && (
          <div className="wechat-theme-empty">
            <span className="remix ri-ruler-line" />
            <p>排版微调功能开发中</p>
          </div>
        )}
      </div>

      {/* 底部操作条 */}
      <div className="wechat-theme-footer">
        {favoriteToast && <span className="wechat-theme-toast">收藏功能开发中</span>}
        <button type="button" className="wechat-theme-action" onClick={handleRandom}>
          <span className="remix ri-shuffle-line" />随机
        </button>
        <button type="button" className="wechat-theme-action" onClick={handleDefault}>
          <span className="remix ri-restart-line" />默认
        </button>
        <button type="button" className="wechat-theme-action" onClick={handleFavorite}>
          <span className="remix ri-star-line" />收藏
        </button>
        <button type="button" className="wechat-theme-action wechat-theme-action--primary" onClick={handleDone}>
          完成
        </button>
      </div>
    </aside>
  )
}

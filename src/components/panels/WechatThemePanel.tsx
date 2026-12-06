import React, { useState } from 'react'
import { useStyleModeStore } from '../../store/styleModeStore'
import { UiSwitch } from '../ui'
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
import '../../styles/wechat-theme.css'

type TabKey = 'free' | 'fine'
type SectionKey = 'color' | 'text' | 'element'

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'free', label: '自由组合' },
  { key: 'fine', label: '排版调整' },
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

export const WechatThemePanel: React.FC = () => {
  const wechatThemeOpen = useStyleModeStore((s) => s.wechatThemeOpen)
  const themeOverrides = useStyleModeStore((s) => s.themeOverrides)
  const setThemeOverrides = useStyleModeStore((s) => s.setThemeOverrides)
  const resetOverrides = useStyleModeStore((s) => s.resetOverrides)
  const setWechatThemeOpen = useStyleModeStore((s) => s.setWechatThemeOpen)

  const [tab, setTab] = useState<TabKey>('free')
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({ color: true, text: true, element: true })

  if (!wechatThemeOpen) return null

  const toggleSection = (key: SectionKey) => setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))

  // ── 控件改覆盖：只改自己字段，spread 保留其它 override ──
  const patchOverride = (patch: Parameters<typeof setThemeOverrides>[0]) => {
    setThemeOverrides({ ...themeOverrides, ...patch })
  }

  const applyHeadingOption = (opt: (typeof HEADING_STYLE_OPTIONS)[number]) => {
    const patch: Partial<typeof themeOverrides> = { headingStyle: opt.id }
    if (opt.h1Style) patch.h1Style = opt.h1Style
    if (opt.headingMark) patch.headingMark = opt.headingMark
    patchOverride(patch)
  }

  const handleRandom = () => setThemeOverrides(randomOverrides())
  const handleDefault = () => resetOverrides()

  // 主题色是调色板之外的十六进制值 → 视为「自定义」，色板加号显示该色并打勾。
  const accentValue = themeOverrides.accent || THEME_COLOR_PALETTE[0] || '#07c160'
  const isCustomAccent = !!themeOverrides.accent && !THEME_COLOR_PALETTE.includes(themeOverrides.accent)
  const handleDone = () => setWechatThemeOpen(false)

  return (
    <aside className="wechat-theme-panel" style={{ '--wt-accent': themeOverrides.accent || 'var(--accent-primary)' } as React.CSSProperties}>
      {/* 头部：标题 + 徽标 + 关闭 */}
      <div className="wechat-theme-header">
        <div className="wechat-theme-title">
          <span className="remix ri-palette-line" />
          <span>自定义主题</span>
        </div>
        <button type="button" className="wechat-theme-close" aria-label="关闭" onClick={() => setWechatThemeOpen(false)}>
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
                <label
                  className={`wechat-theme-swatch wechat-theme-swatch--add${isCustomAccent ? ' active' : ''}`}
                  style={isCustomAccent ? { background: themeOverrides.accent } : undefined}
                  title="自定义颜色"
                  aria-label="自定义颜色"
                >
                  <input
                    type="color"
                    value={accentValue}
                    onChange={(e) => patchOverride({ accent: e.target.value })}
                  />
                  <span className={`remix ${isCustomAccent ? 'ri-check-line' : 'ri-add-line'}`} />
                </label>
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
                    active={themeOverrides.headingStyle === opt.id}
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
                <Chip active={themeOverrides.imageStyle === 'normal'} onClick={() => patchOverride({ imageStyle: 'normal' })}>常规图注</Chip>
                <Chip active={themeOverrides.imageStyle === 'polaroid'} onClick={() => patchOverride({ imageStyle: 'polaroid' })}>拍立得</Chip>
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

        {tab === 'fine' && <FineTuningControls />}
      </div>

      {/* 底部操作条 */}
      <div className="wechat-theme-footer">
        <button type="button" className="wechat-theme-action" onClick={handleRandom}>
          <span className="remix ri-shuffle-line" />随机
        </button>
        <button type="button" className="wechat-theme-action" onClick={handleDefault}>
          <span className="remix ri-restart-line" />默认
        </button>
        <button type="button" className="wechat-theme-action wechat-theme-action--primary" onClick={handleDone}>
          应用
        </button>
      </div>
    </aside>
  )
}

/* ── 排版微调控件（嵌入「排版微调」tab） ── */
const FineTuningControls: React.FC = () => {
  const ft = useStyleModeStore((s) => s.fineTuning)
  const setFt = useStyleModeStore((s) => s.setFineTuning)
  const resetFt = useStyleModeStore((s) => s.resetFineTuning)

  return (
    <div className="fine-tuning-section">
      <div className="fine-tuning-group">
        <span className="fine-tuning-group-title">正文</span>
        <SliderRow label="正文字号" value={ft.bodyFontSize} min={12} max={28} step={1} unit="px"
          onChange={(v) => setFt({ bodyFontSize: v })} />
        <SliderRow label="行距" value={ft.lineHeightOverride} min={1.0} max={2.5} step={0.05} unit="" format={(v) => v.toFixed(2)}
          onChange={(v) => setFt({ lineHeightOverride: v })} />
        <SliderRow label="段落间距" value={ft.paragraphGap} min={0} max={3} step={0.1} unit="em"
          onChange={(v) => setFt({ paragraphGap: v })} />
        <SliderRow label="字间距" value={ft.letterSpacing} min={0} max={6} step={0.5} unit="px"
          onChange={(v) => setFt({ letterSpacing: v })} />
      </div>
      <div className="fine-tuning-group">
        <span className="fine-tuning-group-title">公众号兼容</span>
        <ToggleRow label="首行缩进两字" checked={ft.firstLineIndent} onChange={(v) => setFt({ firstLineIndent: v })} />
        <ToggleRow label="微信兼容模式（标题用 section）" checked={ft.wechatSectionHeading} onChange={(v) => setFt({ wechatSectionHeading: v })} />
        <ToggleRow label="链接自动转为文末参考资料" checked={ft.linksToReferences} onChange={(v) => setFt({ linksToReferences: v })} />
      </div>
      <button type="button" className="fine-tuning-reset-btn" onClick={resetFt}>重置默认</button>
    </div>
  )
}

const SliderRow: React.FC<{
  label: string; value: number; min: number; max: number; step: number; unit: string;
  format?: (v: number) => string; onChange: (v: number) => void
}> = ({ label, value, min, max, step, unit, format, onChange }) => (
  <div className="ft-slider-row">
    <span className="ft-slider-label">{label}</span>
    <input type="range" min={min} max={max} step={step} value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))} />
    <span className="ft-slider-value">{format ? format(value) : `${value}${unit}`}</span>
  </div>
)

const ToggleRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <div className="ft-toggle-row">
    <span className="ft-toggle-label">{label}</span>
    <UiSwitch size="sm" checked={checked} onChange={onChange} />
  </div>
)


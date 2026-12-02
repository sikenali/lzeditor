import React from 'react'
import { useStyleModeStore } from '../../store/styleModeStore'
import type { DevicePlatform } from '../../utils/devicePreview'
import '../../styles/device-preview.css'

/* 常驻头部（参考图 1）：左「公众号排版」+ 下方「公众号/自定义主题」；
   中部居中放置原 style-toolbar-overlay 的按钮（文档样式/显示-隐藏/导出/关闭，无 hover title 提示）；
   右 3 平台标签 + 尺寸滑块。关闭预览由「关闭」按钮接管。 */
const PLATFORM_TABS: { value: DevicePlatform; label: string }[] = [
  { value: 'iphone', label: 'iPhone' },
  { value: 'android', label: 'Android' },
  { value: 'ipad', label: 'iPad' },
]

export interface DevicePreviewBarProps {
  activeStyleName: string
  activeStyle: string
  styleMenuOpen: boolean
  onToggleStyleMenu: () => void
  typographyThemes: Array<{ id: string; name: string; color: string }>
  onPickStyle: (id: string) => void
  cardVisible: boolean
  onToggleCard: () => void
  onExport: () => void
  onClose: () => void
  onCopyWechat: () => void
  copied: boolean
  onToggleThemePanel: () => void
}

export const DevicePreviewBar: React.FC<DevicePreviewBarProps> = (p) => {
  const platform = useStyleModeStore((s) => s.platform)
  const fitScale = useStyleModeStore((s) => s.fitScale)
  const setPlatform = useStyleModeStore((s) => s.setPlatform)
  const setFitScale = useStyleModeStore((s) => s.setFitScale)

  return (
    <div className="device-preview-bar">
      <div className="device-preview-bar-head">
        <div className="device-preview-bar-title">公众号排版</div>
        {/* 公众号 + 自定义主题：标题下方 */}
        <div className="device-preview-bar-head-actions">
          <button className="sidebar-wechat-btn" onClick={p.onCopyWechat}>
            <span className={`remix ${p.copied ? 'ri-check-line' : 'ri-wechat-fill'}`}></span>
            {p.copied ? '已复制' : '公众号'}
          </button>
          <button className="sidebar-wechat-btn" onClick={p.onToggleThemePanel}>
            <span className="remix ri-palette-line"></span>
            <span>自定义主题</span>
          </button>
        </div>
      </div>

      {/* 原 style-toolbar-overlay 的按钮：居中 */}
      <div className="device-preview-bar-center">
        <div className="style-label-group">
          <span className="style-label-text">文档样式:</span>
          <div className="style-select-wrap">
            <button className="style-select-btn" onClick={p.onToggleStyleMenu}>
              <span>{p.activeStyleName}</span>
            </button>
            {p.styleMenuOpen && (
              <>
                <div className="style-select-backdrop" onClick={p.onToggleStyleMenu} />
                <div className="style-select-menu">
                  {p.typographyThemes.map((t) => (
                    <button
                      key={t.id}
                      className={`style-select-item${t.id === p.activeStyle ? ' active' : ''}`}
                      onClick={() => { p.onPickStyle(t.id); p.onToggleStyleMenu() }}
                    >
                      <span className="style-select-dot" style={{ background: t.color }} />
                      <span>{t.name}</span>
                      {t.id === p.activeStyle && <span className="remix ri-check-line style-select-check"></span>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <button className="style-action-btn" onClick={p.onToggleCard}>
          <span className={`remix ${p.cardVisible ? 'ri-eye-off-line' : 'ri-eye-line'}`}></span>
          <span>{p.cardVisible ? '隐藏' : '显示'}</span>
        </button>
        <button className="style-action-btn" onClick={p.onExport}>
          <span className="remix ri-download-2-line"></span>
          <span>导出</span>
        </button>
        <button className="style-action-btn" onClick={p.onClose}>
          <span className="remix ri-close-line"></span>
          <span>关闭</span>
        </button>
      </div>

      <div className="device-preview-bar-controls">
        <div className="device-platform-tabs">
          {PLATFORM_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={`device-platform-tab${platform === tab.value ? ' active' : ''}`}
              onClick={() => setPlatform(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <label className="device-fit-scale">
          <span>尺寸</span>
          <input
            type="range"
            min={0.4}
            max={1}
            step={0.01}
            value={fitScale}
            onChange={(e) => setFitScale(parseFloat(e.target.value))}
          />
          <svg className="device-fit-scale-ticks" viewBox="0 0 72 8" preserveAspectRatio="none" aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => (
              <rect key={i} x={i * 12} y={3} width="1.5" height="2" rx="0.5"
                fill={i % 2 === 0 ? 'currentColor' : 'transparent'} opacity={i % 2 === 0 ? 0.4 : 0.2} />
            ))}
          </svg>
          <span className="device-fit-scale-value">{Math.round(fitScale * 100)}%</span>
        </label>
      </div>
    </div>
  )
}

import React from 'react'
import { useStyleModeStore } from '../../store/styleModeStore'
import type { DevicePlatform } from '../../utils/devicePreview'
import '../../styles/device-preview.css'

/* 常驻头部（优化 #24）：一行三区——
   左：标题「公众号排版」+ 下方「公众号/自定义主题」（上下结构）；
   中：平台标签 + 尺寸滑块（原右侧组件，居中）；
   右：显示/导出/关闭 三个按钮（横排）。
   关闭预览由「关闭」按钮接管；样式选择移到左侧主题卡栏。 */
const PLATFORM_TABS: { value: DevicePlatform; label: string }[] = [
  { value: 'iphone', label: 'iPhone' },
  { value: 'android', label: 'Android' },
  { value: 'ipad', label: 'iPad' },
]

export interface DevicePreviewBarProps {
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
      <div className="device-preview-bar-controls">
        {/* 左：标题 + 公众号/自定义主题（上下结构） */}
        <div className="device-preview-bar-head">
          <div className="device-preview-bar-title">公众号排版</div>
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

        {/* 中：平台标签 + 尺寸滑块（居中） */}
        <div className="device-preview-bar-middle">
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
            <span className="device-fit-scale-label">尺寸</span>
            <input
              type="range"
              min={0.4}
              max={1}
              step={0.01}
              value={fitScale}
              onChange={(e) => setFitScale(parseFloat(e.target.value))}
            />
            <span className="device-fit-scale-value">{Math.round(fitScale * 100)}%</span>
          </label>
        </div>

        {/* 右：显示/导出/关闭（横排） */}
        <div className="device-preview-bar-center">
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
      </div>
    </div>
  )
}

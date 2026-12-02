import React from 'react'
import { useStyleModeStore } from '../../store/styleModeStore'
import type { DevicePlatform } from '../../utils/devicePreview'
import '../../styles/device-preview.css'

/* 常驻头部：左「公众号排版」；右 3 平台标签（纯文字分段控件，激活态跟随强调色）
   + 尺寸比例滑块（带刻度标记）。关闭预览由上方工具栏的「关闭」按钮接管。 */
const PLATFORM_TABS: { value: DevicePlatform; label: string }[] = [
  { value: 'iphone', label: 'iPhone' },
  { value: 'android', label: 'Android' },
  { value: 'ipad', label: 'iPad' },
]

export const DevicePreviewBar: React.FC = () => {
  const platform = useStyleModeStore((s) => s.platform)
  const fitScale = useStyleModeStore((s) => s.fitScale)
  const setPlatform = useStyleModeStore((s) => s.setPlatform)
  const setFitScale = useStyleModeStore((s) => s.setFitScale)

  return (
    <div className="device-preview-bar">
      <div className="device-preview-bar-head">
        <div className="device-preview-bar-title">公众号排版</div>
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
          {/* 自定义 tick 轨道背景（CSS conic-gradient），随 accent 变化 */}
          <svg className="device-fit-scale-ticks" viewBox="0 0 72 8" preserveAspectRatio="none" aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => (
              <rect
                key={i}
                x={i * 12} y={3} width="1.5" height="2" rx="0.5"
                fill={i % 2 === 0 ? 'currentColor' : 'transparent'}
                opacity={i % 2 === 0 ? 0.4 : 0.2}
              />
            ))}
          </svg>
          <span className="device-fit-scale-value">{Math.round(fitScale * 100)}%</span>
        </label>
      </div>
    </div>
  )
}

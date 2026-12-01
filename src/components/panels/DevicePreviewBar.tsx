import React from 'react'
import { useStyleModeStore } from '../../store/styleModeStore'
import type { DevicePlatform } from '../../utils/devicePreview'
import '../../styles/device-preview.css'

/* 常驻头部：3 平台标签 + 适配比例控件（无关闭控件，随「样式模式」段落常驻显示）。
   平台展示标签映射到 store 的 DevicePlatform 值；适配控件写回 setFitScale。 */
const PLATFORM_TABS: { value: DevicePlatform; label: string; icon: string }[] = [
  { value: 'iphone', label: 'iPhone', icon: 'ri-smartphone-line' },
  { value: 'android', label: 'android', icon: 'ri-android-line' },
  { value: 'ipad', label: 'iPad', icon: 'ri-tablet-line' },
]

export const DevicePreviewBar: React.FC = () => {
  const platform = useStyleModeStore((s) => s.platform)
  const fitScale = useStyleModeStore((s) => s.fitScale)
  const setPlatform = useStyleModeStore((s) => s.setPlatform)
  const setFitScale = useStyleModeStore((s) => s.setFitScale)

  return (
    <div className="device-preview-bar">
      <div className="device-preview-bar-head">
        <div className="device-preview-bar-title">
          <span className="remix ri-survey-line"></span>
          <span>真机预览</span>
        </div>
        <div className="device-preview-bar-sub">尺寸按机型逻辑宽度重排，滚动查看全文</div>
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
              <span className={`remix ${tab.icon}`}></span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
        <label className="device-fit-scale">
          <span>适配</span>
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
    </div>
  )
}

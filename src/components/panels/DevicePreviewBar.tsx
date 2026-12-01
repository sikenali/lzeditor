import React from 'react'
import { useStyleModeStore } from '../../store/styleModeStore'
import type { DevicePlatform } from '../../utils/devicePreview'
import '../../styles/device-preview.css'

/* 常驻头部（参考图 1）：左「真机预览」+ 副标题；右 3 平台标签（纯文字分段控件）
   + 适配比例 + 关闭预览 X。平台标签映射到 store 的 DevicePlatform 值；
   适配写回 setFitScale；X 关闭设备外框（setDevicePreviewOpen(false)，内容回落为普通阅读）。 */
const PLATFORM_TABS: { value: DevicePlatform; label: string }[] = [
  { value: 'iphone', label: 'iPhone' },
  { value: 'android', label: 'android' },
  { value: 'ipad', label: 'iPad' },
]

export const DevicePreviewBar: React.FC = () => {
  const platform = useStyleModeStore((s) => s.platform)
  const fitScale = useStyleModeStore((s) => s.fitScale)
  const setPlatform = useStyleModeStore((s) => s.setPlatform)
  const setFitScale = useStyleModeStore((s) => s.setFitScale)
  const setDevicePreviewOpen = useStyleModeStore((s) => s.setDevicePreviewOpen)

  return (
    <div className="device-preview-bar">
      <div className="device-preview-bar-head">
        <div className="device-preview-bar-title">真机预览</div>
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
              {tab.label}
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
        <button
          type="button"
          className="device-preview-bar-x"
          title="关闭预览"
          onClick={() => setDevicePreviewOpen(false)}
        >
          <span className="remix ri-close-line" />
        </button>
      </div>
    </div>
  )
}

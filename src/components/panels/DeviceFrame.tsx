import React from 'react'
import { useStyleModeStore } from '../../store/styleModeStore'
import { deviceWidthFor } from '../../utils/devicePreview'
import '../../styles/device-preview.css'

/* 设备外框：宽度 = deviceWidthFor(platform, fitScale)（宽度重排，不用 transform 缩放）。
   状态栏/底部横条为机型装饰；内部 .style-read-scroll 滚动容器承载阅读内容并透传 scrollRef。
   高度由宿主（样式模式段落的布局容器）提供，框体 flex:1 充满。 */
export const DeviceFrame: React.FC<{
  scrollRef: React.RefObject<HTMLElement>
  children: React.ReactNode
}> = ({ scrollRef, children }) => {
  const platform = useStyleModeStore((s) => s.platform)
  const fitScale = useStyleModeStore((s) => s.fitScale)
  const width = deviceWidthFor(platform, fitScale)

  return (
    <div className="device-frame" data-platform={platform} style={{ width }}>
      <div className="device-frame-statusbar">
        <span className="device-frame-time">9:41</span>
        <span className="device-frame-sys">
          <span className="remix ri-signal-tower-line"></span>
          <span className="remix ri-wifi-line"></span>
          <span className="remix ri-battery-line"></span>
        </span>
      </div>
      <div
        ref={scrollRef as React.RefObject<HTMLDivElement>}
        className="style-read-scroll device-frame-scroll"
      >
        {children}
      </div>
      <div className="device-frame-home"></div>
    </div>
  )
}

import React from 'react'
import { useStyleModeStore } from '../../store/styleModeStore'
import { deviceWidthFor } from '../../utils/devicePreview'
import '../../styles/device-preview.css'

/* 真机外框（参考图 1）：宽度 = deviceWidthFor(platform, fitScale)（宽度重排，不用 transform 缩放）。
   机身（.device-frame-bezel）包住整块「屏幕」(.device-frame-screen)：状态栏 + 微信文章导航头
   + 阅读滚动容器 + 底部手势条。按平台换机身与顶部装饰：
   - iPhone：Dynamic Island（黑胶囊 + 摄像头点）+ 「公众号文章」导航头 + 底部手势条
   - android：顶部挖孔摄像头 + 「文章」导航头（无底部条）
   - iPad：平板比例（更大圆角、更宽）+ 顶部小摄像头（无底部条）
   关闭预览（devicePreviewOpen=false）时切到 .device-frame--plain：隐藏机身/状态栏/导航头/手势条，
   全宽普通阅读。阅读滚动容器（.style-read-scroll）恒在 DOM 中，切换预览不会重挂载正文。 */
export const DeviceFrame: React.FC<{
  scrollRef: React.RefObject<HTMLElement>
  children: React.ReactNode
}> = ({ scrollRef, children }) => {
  const platform = useStyleModeStore((s) => s.platform)
  const fitScale = useStyleModeStore((s) => s.fitScale)
  const open = useStyleModeStore((s) => s.devicePreviewOpen)
  const width = deviceWidthFor(platform, fitScale)

  const isPad = platform === 'ipad'
  const isAndroid = platform === 'android'

  return (
    <div
      className={`device-frame device-frame--${platform}${open ? '' : ' device-frame--plain'}`}
      data-platform={platform}
      style={{ width: open ? width : '100%' }}
    >
      <div className="device-frame-bezel">
        <div className="device-frame-screen">
          {/* 状态栏：时间 + 机型摄像头（Dynamic Island / 挖孔 / 平板摄像头）+ 系统图标 */}
          <div className="device-frame-statusbar">
            <span className="device-frame-time">{isPad ? '9:41' : '16:54'}</span>
            {platform === 'iphone' && (
              <div className="device-frame-island">
                <span className="device-frame-island-cam" />
              </div>
            )}
            {isAndroid && <div className="device-frame-punchhole" />}
            {isPad && <div className="device-frame-topcam" />}
            <span className="device-frame-sys">
              {!isPad && <span className="remix ri-signal-tower-line" />}
              <span className="remix ri-wifi-line"></span>
              <span className="remix ri-battery-line"></span>
            </span>
          </div>

          {/* 微信文章导航头：返回 + 标题 + 「…」菜单 */}
          <div className="device-frame-articlehead">
            <span className="remix ri-arrow-left-s-line device-frame-articlehead-back"></span>
            <span className="device-frame-articlehead-title">{isAndroid ? '文章' : '公众号文章'}</span>
            <span className="device-frame-articlehead-menu">
              <span className="remix ri-more-line"></span>
              <span className="device-frame-articlehead-circle">
                <span className="remix ri-checkbox-blank-circle-line"></span>
              </span>
            </span>
          </div>

          {/* 阅读滚动容器：始终在 DOM，被机身包住；scrollRef 透传给滚动容器 */}
          <div
            ref={scrollRef as React.RefObject<HTMLDivElement>}
            className="style-read-scroll device-frame-scroll"
          >
            {children}
          </div>

          {/* 底部手势条（iPhone / android；iPad 无） */}
          {open && !isPad && (
            <div className="device-frame-home">
              <span className="device-frame-home-bar" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

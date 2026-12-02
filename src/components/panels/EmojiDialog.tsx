import React, { useState } from 'react'
import { UiModal } from '../ui'
import EmojiPicker, { Theme, EmojiStyle } from 'emoji-picker-react'
import type { EmojiClickData } from 'emoji-picker-react'

export const EmojiDialog: React.FC<{ onClose: () => void; onInsert: (text: string) => void }> = ({ onClose, onInsert }) => {
  // 默认跟随应用深浅色，避免深色应用里弹出一整块白底表情面板；
  // 面板内的浅色/深色按钮仍允许手动切换。
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.getAttribute('data-theme') === 'dark' ? Theme.DARK : Theme.LIGHT,
  )

  const handleEmojiClick = (emojiData: EmojiClickData) => {
    onInsert(emojiData.emoji)
    onClose()
  }

  return (
    <UiModal
      open
      onClose={onClose}
      icon="ri-emotion-happy-fill"
      title="表情符号"
      subtitle="选择表情插入到文档中"
      width={900}
      height={520}
    >
      <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16, overflow: 'auto', flex: 1 }}>
        {/* 主题切换 - 与插入图片标签样式一致 */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={`ud-btn${theme === Theme.LIGHT ? ' ud-btn--primary' : ''}`}
            onClick={() => setTheme(Theme.LIGHT)}
            style={{ flex: 1, justifyContent: 'center', flexDirection: 'column', gap: 4, padding: '12px 8px' }}
          >
            <span className="remix ri-sun-line" style={{ fontSize: 18 }}></span>
            <span style={{ fontSize: 12 }}>浅色</span>
          </button>
          <button
            className={`ud-btn${theme === Theme.DARK ? ' ud-btn--primary' : ''}`}
            onClick={() => setTheme(Theme.DARK)}
            style={{ flex: 1, justifyContent: 'center', flexDirection: 'column', gap: 4, padding: '12px 8px' }}
          >
            <span className="remix ri-moon-line" style={{ fontSize: 18 }}></span>
            <span style={{ fontSize: 12 }}>深色</span>
          </button>
        </div>

        {/* Emoji 选择器 - 原生字体渲染：走系统 emoji 字体，零图片资源。
            之前用 Apple 风格 PNG，需要 public/emoji 下 1906 张图（13MB）打进包里，
            而 LPK 容器本身无公网，只能把资源全塞进包体。原生渲染不需要任何外部
            资源，包体省 13MB，也顺带修掉了「换系统就显示不出图」的隐患。 */}
        <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 8, overflow: 'hidden', maxHeight: 380, minHeight: 320 }}>
          <EmojiPicker
            width="100%"
            height={380}
            emojiStyle={EmojiStyle.NATIVE}
            lazyLoadEmojis
            onEmojiClick={handleEmojiClick}
            previewConfig={{ showPreview: false }}
            theme={theme}
            autoFocusSearch={false}
            skinTonesDisabled={true}
          />
        </div>
      </div>
    </UiModal>
  )
}

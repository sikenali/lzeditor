import { useEffect, useRef, useState } from 'react'

/**
 * 让面板在变为不可见后仍保持挂载 `duration` 毫秒，以便播放离场动画。
 * 返回的 `closing` 用于挂上离场动画类名，`mounted` 用于控制是否渲染。
 *
 * 关键点：仅靠「showX 为 false 就不渲染」会让元素立即卸载，CSS 离场动画
 * 根本没有机会播放。这里用 presence 模式延迟卸载，展开（入场）与回收
 * （离场）都有过渡。
 */
export function usePresence(visible: boolean, duration = 200): { mounted: boolean; closing: boolean } {
  const [mounted, setMounted] = useState(visible)
  const [closing, setClosing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wasVisible = useRef(visible)

  useEffect(() => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    if (visible) {
      setMounted(true)
      setClosing(false)
    } else if (wasVisible.current) {
      // 可见 → 不可见：保持挂载，标记离场，动画结束后再卸载。
      setClosing(true)
      timer.current = setTimeout(() => {
        setMounted(false)
        setClosing(false)
        timer.current = null
      }, duration)
    } else {
      setMounted(false)
      setClosing(false)
    }
    wasVisible.current = visible
    return () => {
      if (timer.current) {
        clearTimeout(timer.current)
        timer.current = null
      }
    }
  }, [visible, duration])

  return { mounted, closing }
}

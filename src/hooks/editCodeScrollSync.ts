import { useEffect } from 'react'

/**
 * #125：编辑模式开启「显示模式」后，编辑（Milkdown 所见即所得）与代码（CM6 源码）
 * 左右分屏，二者按滚动比例同步——滚动任一窗格，另一窗格随动到相同进度。
 *
 * 实现：从 .edit-code-split 里查两个滚动容器（.milkdown 与 .cm-scroller），
 * 各自监听 scroll，把「滚动进度 = scrollTop / (scrollHeight - clientHeight)」
 * 映射到另一侧。用短时锁抑制回环（同步写入会异步触发对方 scroll 事件）。
 * 编辑与源码内容同源，按比例同步即可对齐；Milkdown 异步挂载，用 MutationObserver 等待。
 */
export function useEditCodeScrollSync(enabled: boolean, remountKey?: unknown): void {
  useEffect(() => {
    if (!enabled) return
    const split = document.querySelector<HTMLElement>('.edit-code-split')
    if (!split) return

    let milkdown: HTMLElement | null = null
    let cm: HTMLElement | null = null
    let attached = false
    let lockUntil = 0

    const syncTo = (from: HTMLElement, to: HTMLElement) => {
      const fromMax = from.scrollHeight - from.clientHeight
      const toMax = to.scrollHeight - to.clientHeight
      if (fromMax <= 0 || toMax <= 0) return
      const frac = from.scrollTop / fromMax
      const next = frac * toMax
      if (Math.abs(to.scrollTop - next) > 1) to.scrollTop = next
    }

    const onMdScroll = () => {
      if (Date.now() < lockUntil || !milkdown || !cm) return
      lockUntil = Date.now() + 60
      syncTo(milkdown, cm)
    }
    const onCmScroll = () => {
      if (Date.now() < lockUntil || !milkdown || !cm) return
      lockUntil = Date.now() + 60
      syncTo(cm, milkdown)
    }

    const attach = () => {
      if (attached || !milkdown || !cm) return
      milkdown.addEventListener('scroll', onMdScroll, { passive: true })
      cm.addEventListener('scroll', onCmScroll, { passive: true })
      attached = true
    }

    // Milkdown（.milkdown）由 Provider 异步挂载，轮询到两个容器都在后再绑定。
    let raf = 0
    let tries = 0
    const bind = () => {
      if (!milkdown) milkdown = split.querySelector<HTMLElement>('.lzeditor-editor-shell .milkdown')
      if (!cm) cm = split.querySelector<HTMLElement>('.code-editor-shell .cm-scroller')
      if (milkdown && cm) {
        attach()
        return
      }
      if (++tries < 120) raf = requestAnimationFrame(bind)
    }
    bind()

    return () => {
      cancelAnimationFrame(raf)
      if (attached && milkdown) milkdown.removeEventListener('scroll', onMdScroll)
      if (attached && cm) cm.removeEventListener('scroll', onCmScroll)
    }
    // remountKey 变化（例如切到历史/阅读再切回编辑）时编辑区会重建 DOM，
    // 旧监听落在已被移除的节点上；依赖它让 effect 重新绑定新容器。
  }, [enabled, remountKey])
}

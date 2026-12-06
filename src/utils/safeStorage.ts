import { toast } from './toast'

/**
 * localStorage 写入兜底。
 *
 * 之前正文/版本落盘失败都被 `catch {}` 静默吞掉：localStorage 配额（5-10MB）
 * 被大文档或历史版本撑爆后，自动保存会「看起来成功」但实际没写进去，用户无感知。
 * 这里在失败时给出一次可见提示（只提示一次，避免每次输入都弹），并保留
 * console.warn 便于排查。
 */
let quotaWarned = false

export function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value)
    return true
  } catch (e) {
    try { console.warn('[storage] setItem failed:', key, e) } catch { /* ignore */ }
    if (!quotaWarned) {
      quotaWarned = true
      const name = (e as any)?.name || ''
      const quota = name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED'
      toast(
        quota
          ? '本地存储空间不足，自动保存可能失败（可清理历史版本或减少大文档）'
          : '本地存储写入失败，自动保存可能未生效',
        { type: 'error', duration: 5000 },
      )
    }
    return false
  }
}

/** 读取兜底：解析失败返回 null，不抛。 */
export function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/**
 * 数据存储路径。
 *
 * Electron 走 IPC 取系统文档目录（Windows / macOS / Linux 各自规则由
 * `app.getPath('documents')` 决定）；lpk/网页端向本机后端查询持久卷的挂载
 * 路径（lzc-manifest.yml 的 DATA_DIR）。两者都拿不到时再回退 lpk 全局变量。
 *
 * 设置页允许用户改路径：改过的值存在设置存档里，下次启动优先显示它。
 */

/** 读取用户显式设置过的存储路径（设置存档里的 storagePath）。 */
function savedStoragePath(): string {
  try {
    const raw = localStorage.getItem('lzeditor-settings')
    if (!raw) return ''
    const parsed = JSON.parse(raw)
    return typeof parsed?.storagePath === 'string' ? parsed.storagePath.trim() : ''
  } catch {
    return ''
  }
}

/**
 * 当前环境的默认存储路径（用户没改过路径时展示/使用）。
 * Electron 返回系统文档目录下的 LZEditor 目录；lpk 返回持久卷挂载路径。
 */
export async function getDefaultStoragePath(): Promise<string> {
  const electronAPI = (window as any).electronAPI
  if (electronAPI?.getStoragePath) {
    try {
      const r = await electronAPI.getStoragePath()
      if (r?.ok && r.path) return r.path
    } catch { /* IPC 失败回退到 lpk */ }
  }
  // lpk 里 /api 由 lzcinit 转发到后端；后端知道 DATA_DIR。
  try {
    const res = await fetch('/api/storage-path', { cache: 'no-store' })
    if (res.ok) {
      const data = await res.json()
      if (data?.ok && data.path) return String(data.path)
    }
  } catch { /* 离线 / 纯网页端 */ }
  const lpk = (window as any).lpk
  if (lpk?.storagePath) return String(lpk.storagePath)
  return ''
}

/** 当前实际生效的存储路径：用户设置优先，否则用平台默认值。 */
export async function getStoragePath(): Promise<string> {
  const saved = savedStoragePath()
  if (saved) return saved
  return getDefaultStoragePath()
}

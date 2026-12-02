/**
 * 读取当前环境的默认存储路径（设置页「数据存储 → 存储路径」展示用）。
 *
 * Electron 走 IPC 取系统文档目录；lpk 平台读全局 lpk.storagePath；
 * 两者都没有时返回「未设置」，不报错。
 */
export async function getStoragePath(): Promise<string> {
  const electronAPI = (window as any).electronAPI
  if (electronAPI?.getStoragePath) {
    try {
      const r = await electronAPI.getStoragePath()
      if (r?.ok && r.path) return r.path
    } catch { /* IPC 失败回退到 lpk */ }
  }
  const lpk = (window as any).lpk
  if (lpk?.storagePath) return String(lpk.storagePath)
  return '未设置'
}

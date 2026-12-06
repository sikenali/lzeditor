import { useEffect } from 'react'
import { useEditorStore } from '../store/editorStore'
import { useSettingsStore } from '../store/settingsStore'
import { mdToHtml } from '../utils/mdToHtml'
import { markBaselinePending } from '../utils/unsaved'
import { getEditorFacade } from '../components/editor/facade/registry'
import { silentError } from '../utils/silentError'
import { toast } from '../utils/toast'
import { saveDocBody } from '../utils/docSource'

// 主进程只读这三个开关（托盘、关窗即退、新窗口），
// 全量 settings 里带明文 API Key，没必要发进主进程；
// 密钥的持久化由 utils/persistBackup 的本机镜像负责（落盘 0600）。
const APP_SETTING_KEYS = ['showTrayIcon', 'openInNewWindow', 'quitWhenAllWindowsClosed'] as const

/**
 * Electron 桥接：同步行为设置给主进程，并处理「从资源管理器打开文档」。
 *
 * 从 App.tsx 抽出（#6 可维护性）：这块逻辑与主界面渲染无关，单独成 hook 后
 * App.tsx 更聚焦于布局与模式切换。
 */
export function useElectronBridge(): void {
  useEffect(() => {
    const api = window.electronAPI
    if (!api) return
    const pushSettings = () => {
      const s = useSettingsStore.getState()
      api.sendSettings?.(Object.fromEntries(APP_SETTING_KEYS.map(k => [k, s[k]])))
    }
    pushSettings()
    const unsub = useSettingsStore.subscribe(pushSettings)

    const onLocalFile = async (filePath: string) => {
      try {
        useEditorStore.getState().setShowWelcome(false)
        const res = await api.readLocalFile(filePath)
        if (!res?.ok || !res.text) {
          // 主进程会拒绝未授权的路径（file:read 只放行文件关联发放的授权）。
          // 失败必须说出来，否则双击文件只会看到欢迎页消失然后什么都没有。
          toast(`打开文件失败：${res?.error || filePath}`, { type: 'error', duration: 4000 })
          return
        }
        const name = String(res.name || filePath.split(/[\\/]/).pop() || 'untitled.md')
        const es = useEditorStore.getState()
        const id = es.createDoc(name, '', undefined, filePath)
        const html = mdToHtml(res.text)
        es.updateDoc({ md: res.text, html, docsMd: { [id]: res.text } })
        es.setSavedMd(id, res.text)
        saveDocBody(id, res.text, html)
        const facade = getEditorFacade()
        if (facade && facade.getText() !== res.text) {
          // 加载回显会重新序列化内容：标记待定基线，让回显成为已保存基线（#70）。
          markBaselinePending(id)
          facade.setText(res.text)
        }
      } catch (e) { silentError('导入文件写入编辑器失败', e) }
    }
    const offLocalFile = api.onMenuOpenFile?.(onLocalFile)
    return () => {
      unsub()
      offLocalFile?.()
    }
  }, [])
}

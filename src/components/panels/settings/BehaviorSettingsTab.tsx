import React, { useEffect, useState } from 'react'
import { UiInput, UiSwitch, UDSettingRow } from '../../ui'
import { getDefaultStoragePath } from '../../../utils/storagePath'

function renderAppSettings(s: any, u: any) {

  return (
    <div className="settings-section">
      <div className="settings-section-title"><span>应用行为</span></div>
      <UDSettingRow icon="ri-window-fill" label="启动标签页" desc="应用启动时显示多文档标签栏">
        <UiSwitch size="sm" checked={ s.enableTabs !== false } onChange={ v => u('enableTabs', v) } />
      </UDSettingRow>
      <div className="setting-divider" />
      {/* 托盘图标仅客户端生效（主进程有托盘）；lpk/网页端无托盘，不显示该设置（优化 #29） */}
      {!!window.electronAPI && (
        <UDSettingRow icon="ri-notification-3-line" label="显示托盘图标" desc="在系统托盘显示应用图标">
          <UiSwitch size="sm" checked={ s.showTrayIcon === true } onChange={ v => u('showTrayIcon', v) } />
        </UDSettingRow>
      )}
      <div className="setting-divider" />
      <UDSettingRow icon="ri-file-list-3-fill" label="下次启动时自动打开最后编辑的文档" desc="记住上次编辑的文档，下次启动自动打开">
        <UiSwitch size="sm" checked={ s.reopenLastDoc !== false } onChange={ v => u('reopenLastDoc', v) } />
      </UDSettingRow>
      <div className="setting-divider" />
        <UDSettingRow icon="ri-window-line" label="从文件资源管理器打开文档时总在新窗口中打开" desc="双击文件总是在新窗口中打开">
        <UiSwitch size="sm" checked={ s.openInNewWindow || false } onChange={ v => u('openInNewWindow', v) } />
      </UDSettingRow>
      <div className="setting-divider" />
      <UDSettingRow icon="ri-close-circle-fill" label="当所有窗口关闭时退出应用程序" desc="关闭最后一个窗口后完全退出应用">
        <UiSwitch size="sm" checked={ s.quitWhenAllWindowsClosed !== false } onChange={ v => u('quitWhenAllWindowsClosed', v) } />
      </UDSettingRow>
    </div>
  )

}

export const BehaviorSettingsTab: React.FC<{ s: any; u: any }> = ({ s, u }) => {
  // #130：不再显示「未设置」，改成可编辑输入框；空值时展示当前平台默认路径
  // （Electron 系统文档目录 / lpk 持久卷挂载路径），用户可改成自己的目录。
  const [defaultPath, setDefaultPath] = useState<string>('')

  useEffect(() => {
    void getDefaultStoragePath().then(setDefaultPath)
  }, [])

  const storagePath = (typeof s.storagePath === 'string' && s.storagePath) || defaultPath

  return (
    <>
      {renderAppSettings(s, u)}
      <div className="settings-section">
        <div className="settings-section-title"><span>数据存储</span></div>
        <UDSettingRow icon="ri-hard-drive-2-line" label="存储路径" desc="设置、文档与大模型配置会保存在这里，升级/重装后自动恢复">
          <UiInput
            value={storagePath}
            onChange={v => u('storagePath', v)}
            size="sm"
            placeholder="默认存储路径"
            className="storage-path-input"
          />
        </UDSettingRow>
      </div>
    </>
  )
}

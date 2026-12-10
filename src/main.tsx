import React from 'react'
import ReactDOM from 'react-dom/client'
import 'katex/dist/katex.min.css'
// 必须在 App 之前：App 会 import lzeditor 的分层正文样式
import './styles/layer-order.css'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useSettingsStore, loadSettingsFromStorage, DEFAULT_SETTINGS } from './store/settingsStore'
import { rehydrateEditorStoreFromStorage } from './store/editorStore'
import { hydratePersistentState } from './utils/persistBackup'
import { applyTheme } from './hooks/useTheme'
import { applyTypographyTheme } from './styles/typography-themes'
import { DEFAULT_TYPOGRAPHY_THEME } from './styles/acks-mapping'
import './styles/tokens.css'
import './styles/fonts.css'
import './styles/ui.css'
import './styles/globals.css'
import './styles/layout.css'
import './styles/content-theme-sync.css'
import './styles/settings-dialog.css'
import './styles/panels.css'
import './styles/slide-mode.css'
import './styles/floating.css'
import './styles/ai-chat.css'
import './styles/app.css'
import './styles/email-mode.css'
import './styles/welcome-screen.css'
import './styles/scroll-rail.css'

/**
 * #130：先恢复升级/重装前的数据镜像，再装载设置与文档库。
 * 镜像恢复只补本机缺失的键，不会覆盖当前会话已有数据。
 */
async function boot(): Promise<void> {
  await hydratePersistentState()

  // Restore persisted settings and apply theme synchronously before first
  // paint to avoid a flash of wrong theme.
  const saved = loadSettingsFromStorage()
  useSettingsStore.setState({ ...DEFAULT_SETTINGS, ...saved })
  rehydrateEditorStoreFromStorage()

  const state = useSettingsStore.getState()
  applyTheme(state.theme, state.accentColor)
  applyTypographyTheme(state.typographyTheme || DEFAULT_TYPOGRAPHY_THEME)

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>,
  )
}

void boot()

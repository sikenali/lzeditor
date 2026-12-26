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
import './styles/welcome-screen.css'
import './styles/scroll-rail.css'

/**
 * 图片加载失败兜底：`<img>` 的 error 事件不冒泡，用捕获阶段统一接管。
 * 编辑器（Milkdown）/ 即时预览 / 阅读模式都渲染原生 <img>，破图时若只靠
 * 浏览器默认样式，会露出难看的破图标 + alt 文本。这里换成自绘的灰色占位
 * （虚线边框 + 图片图标 + 文件名），明暗主题下都成立。
 * 只改 DOM 显示（换 src 为 data URI），不改文档 markdown 源，不影响功能。
 */
const BROKEN_IMG_FLAG = '__lzBrokenImg'

function brokenImagePlaceholder(name: string): string {
  const safe = (name || 'image').replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 28)
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="112" viewBox="0 0 200 112">` +
    `<rect x="1.5" y="1.5" width="197" height="109" rx="12" fill="rgba(128,128,128,0.07)" stroke="rgba(128,128,128,0.42)" stroke-width="1.5" stroke-dasharray="5 4"/>` +
    `<rect x="72" y="32" width="56" height="38" rx="5" fill="none" stroke="rgba(128,128,128,0.55)" stroke-width="2"/>` +
    `<path d="M72 62l15-12 12 9 9-7 20 14" fill="none" stroke="rgba(128,128,128,0.55)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="84" cy="40" r="4" fill="rgba(128,128,128,0.55)"/>` +
    `<text x="100" y="92" font-size="11" fill="rgba(128,128,128,0.85)" text-anchor="middle" font-family="Inter, sans-serif">${safe}</text>` +
    `</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

window.addEventListener(
  'error',
  (e) => {
    const t = e.target
    if (!(t instanceof HTMLImageElement)) return
    if (t.dataset[BROKEN_IMG_FLAG]) return
    t.dataset[BROKEN_IMG_FLAG] = '1'
    const m = /([^/\\?#]+)$/.exec(t.src || '')
    let file = ''
    if (m) {
      try {
        file = decodeURIComponent(m[1])
      } catch {
        file = m[1]
      }
    }
    const name = t.alt || file || 'image'
    t.src = brokenImagePlaceholder(name)
  },
  true,
)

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

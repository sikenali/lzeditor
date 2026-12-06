/**
 * 跨升级 / 卸载重装的数据镜像。
 *
 * 应用的设置、文档目录与正文、API Key / 大模型配置都存在 localStorage。
 * 浏览器 / Electron 升级通常保留 localStorage，但卸载重装、清理缓存、或
 * lpk 容器替换后可能丢失。这里把 `lzeditor-*` 键镜像到持久位置：
 *  - Electron：主进程写到「存储路径」（默认系统文档目录下的 LZEditor）里的
 *    state.json，卸载重装后仍在。
 *  - lpk / 网页端：后端写到持久卷 DATA_DIR/state.json（lzc-manifest 的
 *    DATA_DIR 在升级/重装后保留）。
 *
 * 注意：镜像包含 `lzeditor-api-keys`（明文密钥）。密钥只留在本机持久位置，
 * 不会发往任何外部服务；落盘文件由主进程/后端收紧为 0600（仅本人可读）。
 *
 * 启动时先做一次 hydration：只补本机缺失的键，避免覆盖用户在这次会话中
 * 已有的数据。之后所有 localStorage 写入都会被节流镜像到持久位置。
 */

type KeyMap = Record<string, string | null>

const KEY_PREFIX = 'lzeditor-'

function isMirrored(key: string): boolean {
  return key.startsWith(KEY_PREFIX)
}

let installed = false
let suppressMirror = false
let pending = new Map<string, string | null>()
let flushTimer: ReturnType<typeof setTimeout> | null = null

function currentStoragePath(): string {
  try {
    const raw = localStorage.getItem('lzeditor-settings')
    if (!raw) return ''
    const parsed = JSON.parse(raw)
    return typeof parsed?.storagePath === 'string' ? parsed.storagePath.trim() : ''
  } catch {
    return ''
  }
}

async function sendState(keys: KeyMap): Promise<void> {
  if (Object.keys(keys).length === 0) return
  const api = (window as any).electronAPI
  if (api?.stateSave) {
    try {
      await api.stateSave({ keys, storagePath: currentStoragePath() })
    } catch { /* 落盘失败不影响编辑 */ }
    return
  }
  try {
    await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys }),
      keepalive: true,
    })
  } catch { /* 离线 / 纯网页端：下次写入再试 */ }
}

function flush(): void {
  flushTimer = null
  if (pending.size === 0) return
  const keys: KeyMap = {}
  for (const [k, v] of pending) keys[k] = v
  pending.clear()
  void sendState(keys)
}

function queue(key: string, value: string | null): void {
  if (!isMirrored(key)) return
  pending.set(key, value)
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(flush, 1000)
}

/** 接管 localStorage 写入，把 lzeditor-* 键节流镜像出去。幂等。 */
export function installPersistMirror(): void {
  if (installed) return
  installed = true

  const originalSetItem = Storage.prototype.setItem
  const originalRemoveItem = Storage.prototype.removeItem

  Storage.prototype.setItem = function (key: string, value: string) {
    originalSetItem.call(this, key, value)
    if (!suppressMirror && this === window.localStorage) queue(key, String(value))
  }
  Storage.prototype.removeItem = function (key: string) {
    originalRemoveItem.call(this, key)
    if (!suppressMirror && this === window.localStorage) queue(key, null)
  }

  window.addEventListener('pagehide', () => {
    if (flushTimer) {
      clearTimeout(flushTimer)
      flush()
    }
  })
}

async function loadRemote(): Promise<KeyMap> {
  const api = (window as any).electronAPI
  if (api?.stateLoad) {
    try {
      const r = await api.stateLoad()
      if (r?.ok && r.keys && typeof r.keys === 'object') return r.keys
    } catch { /* 回退 HTTP */ }
    return {}
  }
  try {
    const res = await fetch('/api/state', { cache: 'no-store' })
    if (!res.ok) return {}
    const data = await res.json()
    return data?.ok && data.keys && typeof data.keys === 'object' ? data.keys : {}
  } catch {
    return {}
  }
}

/**
 * 启动时恢复镜像数据。必须在任何 store 读取 localStorage 之前调用。
 * 只补缺失键；本机已有的值优先（可能是用户刚在别处改过的）。
 */
export async function hydratePersistentState(): Promise<void> {
  installPersistMirror()

  let remote: KeyMap = {}
  try {
    remote = await loadRemote()
  } catch {
    remote = {}
  }

  suppressMirror = true
  try {
    for (const [key, value] of Object.entries(remote)) {
      if (!isMirrored(key) || typeof value !== 'string') continue
      if (localStorage.getItem(key) != null) continue
      localStorage.setItem(key, value)
    }
  } finally {
    suppressMirror = false
  }

  // 远端还没有任何备份（老用户第一次升级到带镜像的版本）：把本机现有
  // lzeditor-* 数据整体上传一次，之后才有可恢复的副本。
  if (Object.keys(remote).length === 0) {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !isMirrored(key)) continue
      queue(key, localStorage.getItem(key))
    }
    if (flushTimer) {
      clearTimeout(flushTimer)
      flush()
    }
  }
}

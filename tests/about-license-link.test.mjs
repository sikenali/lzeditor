import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// 关于页按 lzmail 参考实现不含「开源许可」链接（只有单个居中 GitHub 图标）。
// 许可声明文件已随品牌资源清理移除；如后续重新引入，可在此处恢复存在性断言。
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const about = read('src/components/panels/settings/AboutSettingsTab.tsx')

// ── 不得再指向不存在的 /licenses/ 路径 ──
assert.ok(!about.includes('/licenses/'), 'AboutSettingsTab 不得引用不存在的 /licenses/ 路径（404 死链）')

// ── lzmail 参考实现：关于页只保留单个 GitHub 图标，不含开源许可链接 ──
assert.doesNotMatch(about, /THIRD_PARTY_NOTICES\.md/, '关于页按 lzmail 参考实现不应链接开源许可')

console.log('about license link ok')

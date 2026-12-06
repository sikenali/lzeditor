import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const app = read('src/App.tsx')
const saveUtil = read('src/utils/saveCurrentDoc.ts')

// Ctrl+S 保存：后端记录时间（/api/versions），历史面板非 git 时间线显示最近 10 次
assert.match(app, /saveCurrentDoc/)
assert.match(app, /key === 's'/)              // Ctrl+S 绑定
assert.match(saveUtil, /recordVersion\(/)      // 后端记录保存
assert.match(saveUtil, /addVersion\(/)         // 写回 store（后端成功或本地回退）
assert.match(saveUtil, /source: 'local'/)
assert.match(saveUtil, /nextVersionId\(\)/)
assert.match(saveUtil, /countLineDiff\(/)
assert.match(saveUtil, /formatTimeTs\(/)
assert.doesNotMatch(app, /isVersionSuppressed\(\)/, 'auto-capture 已移除：版本仅由 Ctrl+S 创建')
assert.match(saveUtil, /import \{ countLineDiff, formatTimeTs \} from '\.\/historyTimeline'/)
assert.match(saveUtil, /import \{ nextVersionId \} from '\.\/versionId'/)
assert.match(saveUtil, /import \{ recordVersion \} from '\.\.\/services\/versionApi'/)

console.log('ctrl+s save wiring ok')

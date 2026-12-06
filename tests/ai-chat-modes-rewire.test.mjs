import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const panel = read('src/components/editor/AIPanel.tsx')
const css = read('src/styles/ai-chat.css')

// 4 模式行（图标+文字）删除
assert.doesNotMatch(panel, /className="ai-chat-modes"/, '不得再渲染 4 模式 ai-chat-modes 行')

// 6 个动作 tag 保留
assert.match(panel, /ai-chat-quick-actions/, '快捷动作行保留')
assert.match(panel, /QUICK_ACTIONS\.map/, '6 个动作 tag 用 QUICK_ACTIONS 渲染')

// 单行不换行 + 字号调小
assert.match(css, /\.ai-chat-quick-actions\s*\{[\s\S]*?flex-wrap:\s*nowrap/, 'quick-actions 一行显示不换行（#93）')
assert.match(css, /\.ai-chat-quick-tag\s*\{[\s\S]*?font-size:\s*10px/, 'quick-tag 字号收紧到 10px')

// 4 模式相关样式删除
assert.doesNotMatch(css, /\.ai-chat-mode\s*\{/, '不得残留 .ai-chat-mode 样式')

console.log('ai chat modes rewire checks passed')

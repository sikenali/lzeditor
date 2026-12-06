import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')

// 核心功能含公众号功能说明
assert.match(readme, /公众号/, 'README 核心功能需含公众号功能说明（#83）')
// 副标题上方有 logo 引用
assert.match(readme, /logo\.svg/, 'README 需引用 public/logo.svg（#83）')
const logoIdx = readme.indexOf('logo.svg')
const subtitleIdx = readme.indexOf('轻文档 · Markdown · AI 辅助写作 · 多端可用')
assert.ok(logoIdx > -1 && logoIdx < subtitleIdx, 'logo 应在「轻文档 · …」副标题上方（#83）')
// logo 用绝对 raw URL：内置 README 文档在应用内（构建产物无 dist/public/）相对路径会 404，
// 绝对地址在 GitHub 与应用在线时均可渲染（与远程 badge 一致）。
assert.match(readme, /<img[^>]*src="https:\/\/[^"]*logo\.svg"/, 'logo 必须用 https 绝对地址（避免应用内相对路径 404）')
console.log('readme content ok')

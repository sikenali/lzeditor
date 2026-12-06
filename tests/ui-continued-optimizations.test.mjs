// tests/ui-continued-optimizations.test.mjs
// #124/#125/#126/#135/#136/#137/#79：滚动条动画平滑 / 编辑代码分屏滚动同步 /
// 排版真机预览随内容主题 / 历史 md-doc 随内容主题 / 库侧栏随内容主题 / 竖排工具条收窄。
// 静态源码审计（与仓库 boundary 测试同风格）：锁 JSX 形状与 CSS 规则，防回归。

import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const readOptional = (p) => existsSync(new URL(`../${p}`, import.meta.url)) ? read(p) : ''

const layout = read('src/styles/layout.css')
const deviceCss = read('src/styles/device-preview.css')
const railCss = read('src/styles/scroll-rail.css')
const railTsx = read('src/components/ui/ScrollRail.tsx')
const syncCss = read('src/styles/content-theme-sync.css')
const app = read('src/App.tsx')
const syncHook = read('src/hooks/editCodeScrollSync.ts')

// ── #79：左导航竖排工具条宽度（略宽于图标且容纳尺寸数值），平台图标拉开间距 ──
{
  const bar = deviceCss.match(/\.app\.nav-mode-left \.style-main-col \.device-preview-bar\s*\{[^}]*\}/)?.[0] || ''
  assert.match(bar, /width:\s*40px/, '竖排工具条宽度应为 40px（#79 加宽以容纳尺寸数值）')
  const tabs = deviceCss.match(/\.app\.nav-mode-left \.device-platform-tabs\s*\{[^}]*\}/)?.[0] || ''
  assert.match(tabs, /gap:\s*10px/, '3 个平台图标必须拉开间距（#79）')
  assert.doesNotMatch(bar, /width:\s*64px/, '旧 64px 宽必须移除')
}

// ── #124：轨道靠拢/辐射动画用软曲线（非生硬），标记轻微过冲回弹 ──
{
  assert.match(railCss, /rail-merge-in 640ms cubic-bezier\(0\.16, 1, 0\.3, 1\)/, '靠拢动画必须用软曲线（640ms）')
  assert.match(railCss, /rail-merge-out 520ms cubic-bezier\(0\.4, 0, 0\.2, 1\)/, '收合动画必须用软曲线')
  assert.match(railCss, /rail-marker-radiate 560ms cubic-bezier\(0\.22, 1\.4, 0\.36, 1\)/, '标记辐射必须带轻微回弹（过冲 >1）')
  assert.match(railCss, /rail-marker-collapse/, '关闭时标记必须向中轴收拢')
  assert.match(railCss, /scaleX\(1\.08\)/, '标记辐射必须有过冲回弹')
  assert.match(railCss, /will-change:\s*transform,\s*opacity/, '轨道与标记必须 GPU 提示（will-change）')
}

// #124：viewport 与标记不显示 title 文字，标记是可点击的小横条（button，无文本内容）
{
  // viewport 是空 div（无子文本）
  const viewport = railTsx.match(/className="scroll-rail__viewport"[^>]*>/)?.[0] || ''
  assert.doesNotMatch(viewport, />[^<]*[^\s<][^<]*</, 'viewport 不得含文本节点（title 文字不显示）')
  // 标记是 button，带 aria-label 但无 title 属性、无可见文本
  assert.match(railTsx, /className=\{`scroll-rail__marker scroll-rail__marker--\$\{marker\.kind\}`\}/, '标记必须渲染为小横条')
  assert.match(railTsx, /aria-label=\{marker\.label\}/, '标记必须有 aria-label（无障碍）')
  assert.doesNotMatch(railTsx, /scroll-rail__marker[^}]*title=/, '标记不得有原生 title 提示（title 文字不显示）')
  assert.match(railTsx, /onPick\(marker\.top\)/, '标记点击必须跳转到对应块')
  assert.match(railTsx, /scrollToContentOffset\(top\)/, '标记点击必须走滚动跳转')
}

// ── #125：编辑/代码分屏滚动同步 hook 已接入 App ──
{
  assert.match(app, /useEditCodeScrollSync\(editCodeSplit, appMode\)/, 'App 必须在分屏开启时接入滚动同步（随模式重绑）')
  assert.match(app, /import \{ useEditCodeScrollSync \} from '\.\/hooks\/editCodeScrollSync'/, 'App 必须导入滚动同步 hook')
  assert.match(syncHook, /\.lzeditor-editor-shell \.milkdown/, 'hook 必须找到 Milkdown 滚动容器')
  assert.match(syncHook, /\.code-editor-shell \.cm-scroller/, 'hook 必须找到 CM6 滚动容器')
  assert.match(syncHook, /addEventListener\('scroll'/, 'hook 必须监听两侧滚动事件')
  assert.match(syncHook, /scrollHeight - .*clientHeight/, 'hook 必须按滚动比例同步')
}

// ── #126/#136：排版真机预览表面随内容主题（深色可读） ──
{
  const screen = deviceCss.match(/\.device-frame-screen\s*\{[^}]*\}/)?.[0] || ''
  assert.match(screen, /background:\s*var\(--doc-bg,\s*#fff\)/, '真机屏幕底色必须随内容主题 --doc-bg')
  const scroll = deviceCss.match(/\.device-frame \.style-read-scroll\.device-frame-scroll\s*\{[^}]*\}/)?.[0] || ''
  assert.match(scroll, /background:\s*var\(--doc-bg,\s*#fff\)/, '真机阅读滚动区底色必须随内容主题 --doc-bg')
  assert.doesNotMatch(screen, /background:\s*#fff\s*;/, '不得再硬编码白底')
}

// ── #135：历史预览 md-doc 背景/文字随内容主题（!important 压过内联色值） ──
{
  assert.match(
    syncCss,
    /\.history-scroll-area\[data-content-theme\] \.history-preview-doc \.md-doc[\s\S]*?background:\s*var\(--doc-bg\)\s*!important/,
    '历史 md-doc 背景必须 !important 覆盖为 --doc-bg',
  )
  assert.match(
    syncCss,
    /\.history-scroll-area\[data-content-theme\] \.history-preview-doc \.md-doc[\s\S]*?color:\s*var\(--doc-text\)\s*!important/,
    '历史 md-doc 文字必须 !important 覆盖为 --doc-text',
  )
  assert.match(
    syncCss,
    /\.history-scroll-area\[data-content-theme\] \.history-preview-doc \.md-doc h1[\s\S]*?color:\s*var\(--doc-text\)\s*!important/,
    '历史 md-doc 标题必须随内容主题文字色',
  )
}

// ── #137：库侧边栏背景显式随内容主题 ──
{
  const library = layout.match(/\.sidebar-library\s*\{[^}]*\}/)?.[0] || ''
  assert.match(library, /color-mix\(in srgb, var\(--doc-bg, var\(--background\)\)/, '库侧栏背景必须用 --doc-bg 内容主题表面')
  assert.match(library, /backdrop-filter:\s*blur\(12px\)/, '库侧栏保留玻璃模糊')
}

console.log('ui continued optimizations ok')

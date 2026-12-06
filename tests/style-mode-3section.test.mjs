import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const s = readFileSync(new URL('../src/components/panels/StyleMainPanel.tsx', import.meta.url), 'utf8')
// 3 段式：import 组件/store
assert.match(s, /DevicePreviewBar/, '引入 DevicePreviewBar')
assert.match(s, /DeviceFrame/, '引入 DeviceFrame')
assert.match(s, /WechatThemePanel/, '引入 WechatThemePanel')
assert.match(s, /useStyleModeStore/, '引入 useStyleModeStore')
assert.match(s, /style-main-panel/, '容器类')
// 阅读区顶部常驻预览 + 设备外框包裹 ACKS 宿主
assert.match(s, /DevicePreviewBar/, '阅读区顶部渲染 DevicePreviewBar')
assert.match(s, /DeviceFrame/, 'DeviceFrame 包裹 style-read-acks')
assert.match(s, /scrollRef={bodyRef}|bodyRef/, '滚动容器 ref 透传给 DeviceFrame')
// 竖向卡栏 + 上一/下一（移除 10/页分页）
assert.match(s, /style-cards-inner/, '卡栏容器保留')
assert.doesNotMatch(s, /PAGE_SIZE|pageItems|totalPages|pager-btn/, '移除 10/页分页')
assert.match(s, /上一|上一主题|ri-arrow-up-s-line|handlePrevTheme/, '有上一（主题）')
assert.match(s, /下一|handleNextTheme/, '有下一（主题）')
// 公众号区域新增「主题」按钮 + 保留复制按钮
assert.match(s, /toggleWechatTheme/, '主题按钮开浮层')
assert.match(s, /handleCopyWechat/, '保留公众号复制')
// 切主题清空覆盖
assert.match(s, /resetOverrides/, 'pickStyle 清空覆盖')
// 覆盖进渲染
assert.match(s, /renderAcksArticle/, '渲染走 renderAcksArticle')
assert.match(s, /themeOverrides/, '渲染带覆盖（themeOverrides 传入）')
// 显示/隐藏折叠左卡栏
assert.match(s, /setCardVisible|cardVisible/, '显示/隐藏控制卡栏')
// 复制路径：带自定义覆盖渲染并内联样式（与预览所见一致）
assert.match(s, /renderAcksArticleInlineHtml\(articleHtml, activeStyle, effectiveOverrides\)/, '复制走带自定义覆盖的主题文章')
assert.match(s, /copyRichText\(themedHtml\)/, '复制带主题的内联 HTML')
const css = readFileSync(new URL('../src/styles/panels.css', import.meta.url), 'utf8')
assert.match(css, /\.style-cards-inner/, '卡栏样式')
// 宽度重排（非 transform）由 Task 1 deviceWidthFor + Task 4 DeviceFrame 无 transform 断言覆盖

// 排版模式（样式模式）功能按钮/控件「已实现且接线」的自动化断言（源码级）。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

// ── 1. 设备预览头部 DevicePreviewBar：3 平台切换 / 尺寸滑块 / 标题 / 工具栏按钮 ──
const bar = read('src/components/panels/DevicePreviewBar.tsx')
for (const t of ['iPhone', 'Android', 'iPad']) assert.match(bar, new RegExp(t), `平台标签 ${t}`)
assert.match(bar, /setPlatform/, '平台标签 → setPlatform')
assert.match(bar, /device-fit-scale/, '尺寸控件类')
assert.match(bar, /setFitScale/, '尺寸控件 → setFitScale')
assert.match(bar, /device-fit-scale/, '尺寸控件类')
// 标题已移除（优化 #47）
assert.doesNotMatch(bar, /公众号排版/, '无公众号排版标题')
assert.doesNotMatch(bar, /device-preview-bar-x/, '无关闭预览 X 按钮')
assert.doesNotMatch(bar, /setDevicePreviewOpen\(false\)/, '无内嵌关闭预览逻辑')
assert.match(bar, /device-preview-bar-center/, '显示/导出/关闭 居中控件')
assert.match(bar, /device-preview-bar-middle/, '平台/尺寸 居中控件')
assert.match(bar, /style-action-btn/, '右侧三按钮（显示/导出/关闭）')
assert.doesNotMatch(bar, /style-select-btn/, '样式下拉选择器已移除（优化 #24）')
assert.match(bar, /sidebar-wechat-btn/, '公众号复制按钮内嵌于预览条')

// ── 2. 设备外框 DeviceFrame：按机型渲染 + 滚动容器 ──
const frame = read('src/components/panels/DeviceFrame.tsx')
assert.match(frame, /deviceWidthFor/, '宽度走 deviceWidthFor')
assert.doesNotMatch(frame, /device-frame-island/, 'iPhone 不含 Dynamic Island')
assert.match(frame, /device-frame-punchhole/, 'android 挖孔')
assert.match(frame, /device-frame-topcam/, 'iPad 摄像头')
assert.match(frame, /公众号文章/, '微信文章导航头')
assert.match(frame, /device-frame-articlehead/, '文章头类')
assert.match(frame, /device-frame-home/, '底部手势条')
assert.match(frame, /scrollRef/, '滚动容器 ref 透传')
assert.doesNotMatch(frame, /transform:\s*scale/, '不用 transform 缩放')

// ── 3. 公众号主题面板 WechatThemePanel：全部 token 控件接线 + 排版微调 ──
const panel = read('src/components/panels/WechatThemePanel.tsx')
for (const t of ['自由组合', '排版调整']) assert.match(panel, new RegExp(t), `标签页 ${t}`)
assert.match(panel, /wechat-theme-accordion/, '手风琴/分区')
for (const sec of ['配色', '文字', '元素']) assert.match(panel, new RegExp(sec), `分区 ${sec}`)
assert.match(panel, /setThemeOverrides/, '控件写覆盖')
assert.match(panel, /patchOverride/, '控件合并覆盖（保留其它字段）')
const ctl = [
  ['THEME_COLOR_PALETTE', 'accent', '主题色'],
  ['BG_MODE_OPTIONS', 'bg', '底色'],
  ['HEADING_STYLE_OPTIONS', 'h1Style', '标题样式 h1'],
  ['headingMark', 'headingStyle', '标题样式 mark/id'],
  ['EMPHASIS_OPTIONS', 'emphasis', '加粗颜色'],
  ['HIGHLIGHT_OPTIONS', 'markBg', '荧光笔'],
  ['QUOTE_STYLE_OPTIONS', 'quoteStyle', '引用块'],
  ['imageStyle', 'imageStyle', '图片样式'],
  ['DIVIDER_STYLE_OPTIONS', 'dividerStyle', '分割线'],
  ['CODE_BLOCK_OPTIONS', 'codeBlockBg', '代码块'],
  ['RADIUS_OPTIONS', 'radius', '圆角'],
]
for (const [opt, field, label] of ctl) {
  assert.match(panel, new RegExp(opt), `${label} 选项常量`)
  assert.match(panel, new RegExp(field), `${label} 覆盖字段`)
}
assert.match(panel, /FineTuningControls/, '含排版微调组件')
assert.match(panel, /bodyFontSize/, '正文字号字段')
assert.match(panel, /firstLineIndent|wechatSectionHeading|linksToReferences/, '公众号兼容开关')
assert.match(panel, /randomOverrides/, '随机 → randomOverrides')
assert.match(panel, /resetOverrides/, '默认 → resetOverrides')
assert.match(panel, /setWechatThemeOpen\(false\)/, '应用/关闭 → setWechatThemeOpen(false)')
assert.doesNotMatch(panel, /onPickStyle/, '无 onPickStyle prop（已由 DevicePreviewBar 承担复制/主题入口）')
assert.doesNotMatch(panel, /favoriteToast|handleFavorite/, '无收藏 toast/handler')
for (const t of ['随机', '默认', '应用']) assert.match(panel, new RegExp(t), `底部按钮 ${t}`)
assert.doesNotMatch(panel, /dangerouslySetInnerHTML/, '不用 innerHTML')

// ── 4. 样式主面板 StyleMainPanel：集成 DevicePreviewBar + 排版微调生效 ──
const smp = read('src/components/panels/StyleMainPanel.tsx')
assert.match(smp, /setCardVisible/, '显示/隐藏 → setCardVisible')
assert.match(smp, /setExportOpen/, '导出 → setExportOpen')
assert.match(smp, /setAppMode\('edit'\)/, '关闭 → setAppMode(edit)')
assert.match(smp, /handleCopyWechat/, '公众号复制 → handleCopyWechat')
assert.match(smp, /toggleWechatTheme/, '主题按钮 → toggleWechatTheme')
assert.match(smp, /renderAcksArticleInlineHtml\(articleHtml, activeStyle, effectiveOverrides\)/, '复制走带自定义覆盖的主题文章（所见即所得）')
assert.match(smp, /copyRichText\(themedHtml\)/, '复制带主题的内联 HTML')
// 工具栏现已在 DevicePreviewBar 内部；此处验证 StateMainPanel 把必要数据传入 DPB
assert.match(smp, /onToggleCard=.*setCardVisible/, '卡栏显隐回调接上')
assert.match(smp, /onToggleThemePanel={toggleWechatTheme}/, '自定义主题回调')
assert.match(smp, /onCopyWechat={handleCopyWechat}/, '公众号复制回调')
assert.match(smp, /effectiveOverrides/, '自由组合 + 排版微调合并进渲染器')
assert.match(smp, /toast\(/, '公众号复制后弹出全局 Toast 提示（优化 #49）')
assert.doesNotMatch(smp, /wechat-copy-notice|copyNotice/, '复制提示改为 Toast，不再用常驻条（优化 #49）')
// 主题卡片全量 + 上一/下一
assert.match(smp, /ACKS_THEME_IDS\.map/, '卡栏全量渲染')
assert.match(smp, /handlePrevTheme/, '上一主题')
assert.match(smp, /handleNextTheme/, '下一主题')
for (const t of ['上一主题', '下一主题']) assert.match(smp, new RegExp(t), `主题切换文案 ${t}`)
assert.match(smp, /pickStyle/, '选主题 → pickStyle')
assert.match(smp, /resetOverrides/, '切主题清空覆盖')
assert.match(smp, /renderAcksArticle/, '预览走 renderAcksArticle')
assert.match(smp, /themeOverrides/, '预览带覆盖')
assert.match(smp, /WechatThemePanel/, '渲染公众号主题面板')
// 排版微调通过 DevicePreviewBar/WechatThemePanel 的 fineTuning store + renderAcksArticle 中的后处理生效
assert.match(smp, /fineTuning\.paragraphGap|setFineTuning/, '排版微调状态与 store 接线')
assert.match(smp, /applyTypographyOverrides/, '排版变量写入 :root')

console.log('style-mode buttons ok')

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const s = readFileSync(new URL('../src/components/panels/WechatThemePanel.tsx', import.meta.url), 'utf8')
assert.match(s, /wechat-theme-panel/, '浮层类')
assert.match(s, /wechat-theme-tabs/, '标签页')
// 当前 tab：自由组合 + 排版调整（预设主题/我的收藏 已移除）
for (const t of ['自由组合', '排版调整']) assert.match(s, new RegExp(t), `标签 ${t}`)
assert.doesNotMatch(s, /预设主题/, '无预设主题标签')
assert.doesNotMatch(s, /我的收藏/, '无我的收藏标签')
assert.match(s, /wechat-theme-accordion/, '手风琴')
for (const sec of ['配色', '文字', '元素']) assert.match(s, new RegExp(sec), `分区 ${sec}`)
// token 控件接 store
assert.match(s, /setThemeOverrides/, '控件写覆盖')
assert.match(s, /patchOverride/, '控件合并覆盖（保留其它字段）')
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
  assert.match(s, new RegExp(opt), `${label} 选项常量`)
  assert.match(s, new RegExp(field), `${label} 覆盖字段`)
}
for (const t of ['常规图注', '拍立得']) assert.match(s, new RegExp(t), `图片选项 ${t}`)
// 底部按钮（随机/默认/应用，无收藏）
assert.match(s, /randomOverrides/, '随机 → randomOverrides')
assert.match(s, /resetOverrides/, '默认 → resetOverrides')
assert.match(s, /setWechatThemeOpen\(false\)/, '应用/关闭 → setWechatThemeOpen(false)')
assert.doesNotMatch(s, /onPickStyle/, '无 onPickStyle prop')
assert.doesNotMatch(s, /favoriteToast|handleFavorite/, '无收藏 toast/handler')
for (const t of ['随机', '默认', '应用']) assert.match(s, new RegExp(t), `底部按钮 ${t}`)
// 排版微调
assert.match(s, /FineTuningControls/, '含排版微调组件')
assert.match(s, /bodyFontSize|lineHeightOverride|paragraphGap|letterSpacing/, '正文滑块字段')
assert.match(s, /firstLineIndent|wechatSectionHeading|linksToReferences/, '公众号兼容开关字段')
assert.doesNotMatch(s, /dangerouslySetInnerHTML/, '不用 innerHTML')
console.log('wechat-theme-panel ok')

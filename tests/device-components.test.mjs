import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const bar = readFileSync(new URL('../src/components/panels/DevicePreviewBar.tsx', import.meta.url), 'utf8')
const frame = readFileSync(new URL('../src/components/panels/DeviceFrame.tsx', import.meta.url), 'utf8')
// 常驻头部：3 平台标签（iPhone/Android/iPad）+ 尺寸滑块；无标题「公众号排版」、无关闭按钮、无副标题
for (const t of ['iPhone','Android','iPad']) assert.match(bar, new RegExp(t), `平台标签 ${t}`)
assert.doesNotMatch(bar, /公众号排版/, '无公众号排版标题（优化 #47）')
assert.match(bar, /device-platform-tab/, '平台标签类')
assert.match(bar, /device-fit-scale/, '尺寸控件类')
assert.match(bar, /setFitScale/, '尺寸控件 → setFitScale')
// 设备外框：宽度重排（无 transform）、内部滚动容器 + scrollRef
assert.match(frame, /deviceWidthFor/, '宽度用 deviceWidthFor')
assert.match(frame, /style-read-scroll/, '内部滚动容器')
assert.match(frame, /scrollRef/, '滚动容器 ref 透传')
assert.match(frame, /device-frame/, '外框类')
assert.doesNotMatch(frame, /transform:\s*scale/, '不用 transform 缩放')
// iPhone 状态栏：不再含 Dynamic Island（已移除黑胶囊）
assert.doesNotMatch(frame, /device-frame-island/, 'iPhone 不含 Dynamic Island 黑胶囊')
// #64：真机外框用 aspect-ratio 保持真实机型比例（高度由宽度推导，不被拉满宿主高度）
const deviceCss = readFileSync(new URL('../src/styles/device-preview.css', import.meta.url), 'utf8')
assert.match(deviceCss, /\.device-frame\s*\{[^}]*aspect-ratio:\s*var\(--device-aspect/, 'device-frame 必须用 aspect-ratio 保持真实比例（#64）')
assert.match(deviceCss, /\.device-frame--iphone[^}]*--device-aspect:\s*375\s*\/\s*844/, 'iPhone 比例 375/844（#64）')
assert.match(deviceCss, /\.device-frame--android[^}]*--device-aspect:\s*360\s*\/\s*800/, 'Android 比例 360/800（#64）')
assert.match(deviceCss, /\.device-frame--ipad[^}]*--device-aspect:\s*768\s*\/\s*1024/, 'iPad 比例 768/1024（#64）')
// 宿主 flex 居中（配合 max-height 收拢）
const panelsCss = readFileSync(new URL('../src/styles/panels.css', import.meta.url), 'utf8')
assert.match(panelsCss, /\.device-frame-host\s*\{[^}]*display:\s*flex/, 'device-frame-host 必须 flex 居中（#64）')

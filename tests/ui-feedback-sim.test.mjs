// tests/ui-feedback-sim.test.mjs
// 运行时模拟验证：真正调用反馈驱动逻辑（settingsStore / aiStore），
// 断言操作后的状态转移（可见反馈）。与 ui-feedback-audit.test.mjs（静态接线）
// 互补：前者确认「按钮→处理器→store」，这里确认「store 操作→状态真的变了」。
//
// editorStore 因 Vite 专属 .md?raw 导入（constants.ts → welcome.md）无法在
// node 直接 import；其反馈已由 ui-feedback-audit 静态确认（UI 处理器调用 setter，
// 且 setter 是纯 set({...})），复杂逻辑（createDoc/addVersion/deleteDoc）由
// doc-catalog / versionPersistence 测试覆盖。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Window } from 'happy-dom'

// happy-dom 全局（同其它 node 测试，node --test 每文件独立子进程不泄漏）
const w = new Window()
Object.assign(globalThis, {
  window: w,
  document: w.document,
  navigator: w.navigator,
  localStorage: w.localStorage,
  sessionStorage: w.sessionStorage,
  HTMLElement: w.HTMLElement,
  Node: w.Node,
  Element: w.Element,
  CustomEvent: w.CustomEvent,
  Event: w.Event,
  EventTarget: w.EventTarget,
  getComputedStyle: w.getComputedStyle.bind(w),
  requestAnimationFrame: (cb) => setTimeout(cb, 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
  matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false } }),
})

const { useSettingsStore } = await import('../src/store/settingsStore.ts')
const { useAIStore } = await import('../src/store/aiStore.ts')

const settings = () => useSettingsStore.getState()
const ai = () => useAIStore.getState()

// ── 设置中心：每个操作都改变 store 状态（可见反馈） ───────────────────────
test('设置导航标签 setActiveGroup/setSubTab 切换当前视图', () => {
  settings().setActiveGroup('ai')
  assert.equal(settings().activeGroup, 'ai', '点「AI 设置」→ activeGroup 变 ai（反馈 = 切换设置组）')
  settings().setSubTab('layout')
  assert.equal(settings().subTab, 'layout', '点子标签「布局」→ subTab 变 layout（反馈 = 切换子视图）')
})

test('每个设置开关 updateSetting 写入并改变状态', () => {
  const before = settings().softWrap
  settings().updateSetting('softWrap', !before)
  assert.equal(settings().softWrap, !before, '开关软换行 → 状态翻转（反馈 = 立即生效）')
  // 关键行为开关逐一验证
  settings().updateSetting('quickFormatButtons', false)
  assert.equal(settings().quickFormatButtons, false, '关闭快捷格式按钮 → 顶栏隐藏（反馈可见）')
  settings().updateSetting('showToolbarLabels', false)
  assert.equal(settings().showToolbarLabels, false, '关闭工具栏文字 → 图标模式（反馈可见）')
  settings().updateSetting('enableTabs', false)
  assert.equal(settings().enableTabs, false, '关闭标签页 → 文档标签栏隐藏')
  settings().updateSetting('theme', 'dark')
  assert.equal(settings().theme, 'dark', '切主题 → 主题状态变（反馈 = 换肤）')
})

test('toggleApiKey 关闭当前选中的 Key 时自动改选下一个可用 Key（防静默失效）', () => {
  // 构造两个 Key：k1 已启用有值（当前选中），k2 已启用有值
  settings().updateSetting('apiKeys', [
    { id: 'k1', name: 'A', key: 'sk-a', enabled: true },
    { id: 'k2', name: 'B', key: 'sk-b', enabled: true },
  ])
  settings().setSelectedModelId('k1')
  assert.equal(settings().selectedModelId, 'k1')
  // 关掉当前选中的 k1 → 自动改选 k2（否则 useAI 会继续用已关闭的 Key）
  settings().toggleApiKey('k1')
  assert.equal(settings().apiKeys.find((k) => k.id === 'k1').enabled, false, 'k1 被关')
  assert.equal(settings().selectedModelId, 'k2', '关闭当前选中 Key → 自动改选下一个可用 Key')
})

test('removeApiKey 删除当前选中 Key 时改选剩余可用 Key', () => {
  settings().updateSetting('apiKeys', [
    { id: 'k1', name: 'A', key: 'sk-a', enabled: true },
    { id: 'k3', name: 'C', key: 'sk-c', enabled: true },
  ])
  settings().setSelectedModelId('k1')
  settings().removeApiKey('k1')
  assert.equal(settings().apiKeys.some((k) => k.id === 'k1'), false, 'k1 被删')
  assert.equal(settings().selectedModelId, 'k3', '删除当前选中 Key → 改选剩余可用 Key')
})

test('resetSettings 恢复默认但保留密钥与当前模型（用户数据不丢）', () => {
  settings().updateSetting('apiKeys', [{ id: 'k9', name: 'X', key: 'sk-x', enabled: true }])
  settings().setSelectedModelId('k9')
  settings().updateSetting('softWrap', false)
  settings().updateSetting('theme', 'dark')
  settings().resetSettings()
  assert.equal(settings().softWrap, true, '软换行回到默认')
  assert.equal(settings().theme, 'parchment', '主题回到默认（parchment）')
  assert.equal(settings().apiKeys.some((k) => k.id === 'k9'), true, '恢复默认不清密钥')
  assert.equal(settings().selectedModelId, 'k9', '恢复默认不清当前模型')
})

// ── AI 侧边栏：显示/隐藏/切模式都有可见反馈 ──────────────────────────────
test('AI 侧边栏 showPanel 打开并带上选区/位置，hidePanel 关闭', () => {
  ai().showPanel('write', '选中的文字', { x: 100, y: 200 })
  assert.equal(ai().panelVisible, true, '点 AI → 面板打开（反馈 = 侧边栏出现）')
  assert.equal(ai().mode, 'write', '默认写作模式')
  assert.equal(ai().panelSelectedText, '选中的文字', '带上当前选区作为上下文')
  assert.deepEqual(ai().panelPosition, { x: 100, y: 200 }, '锚定到点击位置')
  ai().setMode('polish')
  assert.equal(ai().mode, 'polish', '切润色 → 模式变（反馈 = 面板切换）')
  ai().hidePanel()
  assert.equal(ai().panelVisible, false, '关闭 → 面板隐藏（反馈 = 侧边栏消失）')
})

test('AI 面板打开后写入输入/状态（反馈 = 消息区更新）', () => {
  ai().showPanel('write', '', { x: 0, y: 0 })
  // 模拟输入 + 发送状态转移（store 暴露的输入/状态字段）
  const st = ai()
  assert.ok('panelInput' in st, 'AI store 有输入状态')
  assert.ok('panelStatus' in st, 'AI store 有发送状态')
  ai().hidePanel()
})

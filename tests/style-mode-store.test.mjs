import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
const { useStyleModeStore } = await import('../src/store/styleModeStore.ts')
const initial = useStyleModeStore.getState()
beforeEach(() => useStyleModeStore.setState(initial, true))
test('初始态', () => {
  const s = useStyleModeStore.getState()
  assert.equal(s.platform, 'iphone'); assert.equal(s.fitScale, 0.73)
  assert.equal(s.wechatThemeOpen, false); assert.deepEqual(s.themeOverrides, {})
  assert.equal(s.cardVisible, false)
})
test('平台/缩放/卡栏 setter', () => {
  const s = useStyleModeStore.getState()
  s.setPlatform('ipad'); s.setFitScale(0.5); s.setCardVisible(false)
  const st = useStyleModeStore.getState()
  assert.equal(st.platform, 'ipad'); assert.equal(st.fitScale, 0.5); assert.equal(st.cardVisible, false)
})
test('主题覆盖 set/reset', () => {
  const s = useStyleModeStore.getState()
  s.setThemeOverrides({ accent: '#123456', radius: 8 })
  assert.deepEqual(useStyleModeStore.getState().themeOverrides, { accent: '#123456', radius: 8 })
  s.resetOverrides()
  assert.deepEqual(useStyleModeStore.getState().themeOverrides, {})
})
test('侧边栏开关', () => {
  const s = useStyleModeStore.getState()
  s.toggleWechatTheme(); assert.equal(useStyleModeStore.getState().wechatThemeOpen, true)
  s.setWechatThemeOpen(false); assert.equal(useStyleModeStore.getState().wechatThemeOpen, false)
})

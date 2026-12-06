// 设备真机预览：纯逻辑（宽度重排，无 transform）
// 渲染宽度 = 平台逻辑宽 × 适配比例，由设备框组件消费。

export type DevicePlatform = 'iphone' | 'android' | 'ipad'
// 同名运行时导出：tests/*.mjs 以 ESM 具名导入该类型名，需实际导出存在
export const DevicePlatform: readonly DevicePlatform[] = ['iphone', 'android', 'ipad']

/** 各平台逻辑宽度（CSS px） */
export const DEVICE_LOGICAL_WIDTH: Record<DevicePlatform, number> = {
  iphone: 375,
  android: 360,
  ipad: 768,
}

/** 默认适配缩放 */
export const DEFAULT_FIT_SCALE = 0.73

/** 设备框重排宽度（取整的 CSS px） */
export function deviceWidthFor(platform: DevicePlatform, fitScale: number): number {
  return Math.round(DEVICE_LOGICAL_WIDTH[platform] * fitScale)
}

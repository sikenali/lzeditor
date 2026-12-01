import { create } from 'zustand'
import type { DevicePlatform } from '../utils/devicePreview'
import type { AcksThemeOverrides } from '../styles/acks-overrides'

export interface StyleModeState {
  platform: DevicePlatform
  fitScale: number
  wechatThemeOpen: boolean
  themeOverrides: AcksThemeOverrides
  cardVisible: boolean
  devicePreviewOpen: boolean

  setPlatform: (platform: DevicePlatform) => void
  setFitScale: (fitScale: number) => void
  toggleWechatTheme: () => void
  setWechatThemeOpen: (open: boolean) => void
  setThemeOverrides: (overrides: AcksThemeOverrides) => void
  resetOverrides: () => void
  setCardVisible: (visible: boolean) => void
  setDevicePreviewOpen: (open: boolean) => void
}

export const useStyleModeStore = create<StyleModeState>((set) => ({
  platform: 'iphone',
  fitScale: 0.73,
  wechatThemeOpen: false,
  themeOverrides: {},
  cardVisible: true,
  devicePreviewOpen: true,

  setPlatform: (platform) => set({ platform }),
  setFitScale: (fitScale) => set({ fitScale }),
  toggleWechatTheme: () => set((state) => ({ wechatThemeOpen: !state.wechatThemeOpen })),
  setWechatThemeOpen: (wechatThemeOpen) => set({ wechatThemeOpen }),
  setThemeOverrides: (themeOverrides) => set({ themeOverrides }),
  resetOverrides: () => set({ themeOverrides: {} }),
  setCardVisible: (cardVisible) => set({ cardVisible }),
  setDevicePreviewOpen: (devicePreviewOpen) => set({ devicePreviewOpen }),
}))

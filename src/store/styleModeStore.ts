import { create } from 'zustand'
import type { DevicePlatform } from '../utils/devicePreview'
import type { AcksThemeOverrides, FineTuningOverrides } from '../styles/acks-overrides'

const DEFAULT_FINE_TUNING: FineTuningOverrides = {
  bodyFontSize: 16,
  lineHeightOverride: 1.75,
  paragraphGap: 1.1,
  letterSpacing: 0,
  firstLineIndent: false,
  wechatSectionHeading: true,
  linksToReferences: true,
}

export interface StyleModeState {
  platform: DevicePlatform
  fitScale: number
  wechatThemeOpen: boolean
  themeOverrides: AcksThemeOverrides
  cardVisible: boolean
  devicePreviewOpen: boolean
  fineTuning: FineTuningOverrides

  setPlatform: (platform: DevicePlatform) => void
  setFitScale: (fitScale: number) => void
  toggleWechatTheme: () => void
  setWechatThemeOpen: (open: boolean) => void
  setThemeOverrides: (overrides: AcksThemeOverrides) => void
  resetOverrides: () => void
  setCardVisible: (visible: boolean) => void
  setDevicePreviewOpen: (open: boolean) => void
  setFineTuning: (patch: Partial<FineTuningOverrides>) => void
  resetFineTuning: () => void
}

export const useStyleModeStore = create<StyleModeState>((set) => ({
  platform: 'iphone',
  fitScale: 0.73,
  wechatThemeOpen: false,
  themeOverrides: {},
  cardVisible: false,
  devicePreviewOpen: true,
  fineTuning: DEFAULT_FINE_TUNING,

  setPlatform: (platform) => set({ platform }),
  setFitScale: (fitScale) => set({ fitScale }),
  toggleWechatTheme: () => set((state) => ({ wechatThemeOpen: !state.wechatThemeOpen })),
  setWechatThemeOpen: (wechatThemeOpen) => set({ wechatThemeOpen }),
  setThemeOverrides: (themeOverrides) => set({ themeOverrides }),
  resetOverrides: () => set({ themeOverrides: {} }),
  setCardVisible: (cardVisible) => set({ cardVisible }),
  setDevicePreviewOpen: (devicePreviewOpen) => set({ devicePreviewOpen }),
  setFineTuning: (patch) =>
    set((state) => ({
      fineTuning: { ...state.fineTuning, ...patch },
    })),
  resetFineTuning: () => set({ fineTuning: DEFAULT_FINE_TUNING }),
}))

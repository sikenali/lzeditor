import React, { useEffect, useState } from 'react'
import { useSettingsStore, saveSettingsToStorage, ACCENT_PRESETS, getAccentColor } from '../../store/settingsStore'
import type { SettingsGroup } from '../../shared/types'
import { UiModal, UiButton } from '../../components/ui'
import { toast } from '../../utils/toast'
import { EditorSettingsTab } from './settings/EditorSettingsTab'
import { LayoutSettingsTab } from './settings/LayoutSettingsTab'
import { SymbolSpellSettingsTab } from './settings/SymbolSpellSettingsTab'
import { BehaviorSettingsTab } from './settings/BehaviorSettingsTab'
import { ShortcutSettingsTab } from './settings/ShortcutSettingsTab'
import { ModelSettingsTab } from './settings/ModelSettingsTab'
import { AboutSettingsTab } from './settings/AboutSettingsTab'

type SubTab = { id: string; label: string; icon: string }

/* ── 顶层导航（DESIGN.md §3.3 / bid-maker SettingsModal.vue） ── */
const NAV_GROUPS: { id: SettingsGroup; label: string; icon: string; subs: SubTab[] }[] = [
  { id: 'theme', label: '主题设置', icon: 'ri-palette-line', subs: [] },
  {
    id: 'ai', label: '模型管理', icon: 'ri-cpu-line',
    subs: [],
  },
  {
    id: 'profile', label: '个性设置', icon: 'ri-user-settings-line',
    subs: [
      { id: 'editor', label: '编辑设置', icon: 'ri-edit-2-line' },
      { id: 'layout', label: '排版设置', icon: 'ri-layout-line' },
      { id: 'symbol', label: '符号拼写', icon: 'ri-quill-pen-line' },
      { id: 'app', label: '应用行为', icon: 'ri-apps-line' },
      { id: 'shortcut', label: '快捷键设置', icon: 'ri-keyboard-fill' },
    ],
  },
  { id: 'about', label: '关于', icon: 'ri-information-line', subs: [] },
]

/* 面板长宽：紧凑化（优化 #30）—— 更小的窗口，字体/间距在 settings-dialog.css 统一收紧 */
const PANEL_WIDTH = '74vw'
const PANEL_HEIGHT = '82vh'
const PANEL_MAX_WIDTH = 1040

export const SettingsDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const settings = useSettingsStore()
  const activeGroup = settings.activeGroup
  const setActiveGroup = settings.setActiveGroup
  const setSubTab = settings.setSubTab
  const subTab = settings.subTab ?? ''
  const updateSetting = settings.updateSetting

  const allGroups = NAV_GROUPS
  const group = allGroups.find(g => g.id === activeGroup) ?? allGroups[0]
  const subs = group.subs

  // 分组切换时把子标签复位到第一个
  useEffect(() => {
    if (subs.length && !subs.some(t => t.id === subTab)) setSubTab(subs[0].id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroup])

  // 设置中心不设「保存」按钮（对齐 bid-maker）：改动即时生效并即时落盘
  useEffect(() => {
    saveSettingsToStorage(useSettingsStore.getState())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings])

  const leftNav = (
    <nav className="settings-nav-list">
      {allGroups.map(item => (
        <button
          key={item.id}
          type="button"
          className={`settings-nav-row${activeGroup === item.id ? ' active' : ''}`}
          onClick={() => { setActiveGroup(item.id as SettingsGroup); setSubTab(item.subs[0]?.id ?? '') }}
        >
          <span className={`remix settings-nav-ico ${item.icon}`}></span>
          <span className="settings-nav-txt">{item.label}</span>
        </button>
      ))}
    </nav>
  )

  const rightTop = subs.length > 1 ? (
    <div className="settings-subtabs">
      {subs.map(tab => (
        <button
          key={tab.id}
          type="button"
          className={`settings-subtab${subTab === tab.id ? ' active' : ''}`}
          onClick={() => setSubTab(tab.id)}
        >
          <span className={`remix ${tab.icon}`}></span>
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  ) : null

  const settingsContent = (
    <div className="settings-content">
      {group.id === 'theme' && <ThemeSettingsView s={settings} u={updateSetting} />}
      {group.id === 'ai' && <ModelSettingsTab />}
      {group.id === 'profile' && (
        // subTab 可能残留旧值（如已删除的 'content'），归一为第一个子标签（编辑设置）
        subTab === 'layout'
          ? <LayoutSettingsTab s={settings} u={updateSetting} />
          : subTab === 'symbol'
            ? <SymbolSpellSettingsTab s={settings} u={updateSetting} />
            : subTab === 'app'
              ? <BehaviorSettingsTab s={settings} u={updateSetting} />
              : subTab === 'shortcut'
                ? <ShortcutSettingsTab />
                : <EditorSettingsTab s={settings} u={updateSetting} />
      )}
      {group.id === 'about' && <AboutSettingsTab />}
    </div>
  )

  return (
    <UiModal
      open
      onClose={onClose}
      icon="ri-settings-3-line"
      title="设置中心"
      subtitle="选择要进入的设置界面"
      width={PANEL_WIDTH}
      maxWidth={PANEL_MAX_WIDTH}
      height={PANEL_HEIGHT}
      bodyPadding={false}
      closeOnOverlay={false}
    >
      <div className="settings-panel-shell">
        {leftNav}
        <div className="settings-panel-content">
          {rightTop}
          {settingsContent}
        </div>
      </div>
    </UiModal>
  )
}

/* ═══════════════════════════════════════════
   主题设置 — bid-maker ThemeSettingsView
══════════════════════════════════════════════ */
const THEME_OPTIONS = [
  {
    id: 'parchment', name: '浅色主题 · 冷科技',
    desc: '当前默认，长时间阅读不易疲劳',
    skin: '#F4F7FA', topbar: '#FFFFFF', content: '#D4DEEB', previewBg: '#F4F7FA',
  },
  {
    id: 'dark', name: '深色主题 · 深空',
    desc: '夜间或暗光环境编辑作业更护眼',
    skin: '#0A0F18', topbar: '#151D2C', content: '#1E2A3A', previewBg: '#0A0F18',
  },
] as const

const LAYOUT_OPTIONS = [
  { id: 'top', name: '顶栏模式 · 居中导航', desc: '工具栏在顶栏居中排布，状态栏固定在底部' },
  { id: 'left', name: '侧边栏模式 · 左侧导航', desc: '工具栏固定在左侧竖列居中，编辑器居中排布' },
] as const

/** 内容主题：编辑区/预览/阅读模式共用的文档调色板，颜色取自
 *  additional/milkdown/textus/theme/content-themes.css 的 --doc-bg。 */
const CONTENT_THEME_OPTIONS = [
  { id: 'paper', name: '纸张 · 暖米色', desc: 'Textus 暖纸张，正文无衬线 Inter', bg: '#faf6ee' },
  { id: 'slate', name: '石板 · 冷灰蓝', desc: '冷色调，蓝色强调，低干扰', bg: '#f7f8fa' },
  { id: 'forest', name: '森林 · 低饱和绿', desc: '低饱和绿色，长时间阅读护眼', bg: '#f5f7f2' },
] as const

function ThemeSettingsView({ s, u }: { s: any; u: any }) {
  const theme = s.theme
  const accent = s.accentColor
  const navMode = s.navMode || 'top'
  const contentTheme = s.contentTheme || 'paper'
  // accentColor 存的是预设 id 或原始 16 进制色值，后者视为「自定义」
  const isCustomAccent = /^#[0-9a-fA-F]{6}$/.test(String(accent))
  const [confirmReset, setConfirmReset] = useState(false)

  const resetAll = () => {
    useSettingsStore.getState().resetSettings()
    setConfirmReset(false)
    toast('已恢复默认')
  }

  // navMode 由 App 响应式渲染 topLayout/leftLayout，切换即时生效，无需刷新
  const changeLayout = (id: 'top' | 'left') => {
    if (id === navMode) return
    u('navMode', id)
    const name = LAYOUT_OPTIONS.find(l => l.id === id)?.name || ''
    toast(`已切换布局：${name}`)
  }

  return (
    <div className="theme-settings-view">
      {/* 页面头部卡片 */}
      <div className="page-header-card">
        <div className="page-header-content">
          <div className="page-header-info">
            <div className="page-breadcrumb">
              <span>首页</span>
              <span className="sep">/</span>
              <span>设置中心</span>
              <span className="sep">/</span>
              <span className="current">主题设置</span>
            </div>
            <div className="page-header-title">
              <h1>主题设置</h1>
              <p>统一切换外观底色、强调色与导航布局模式，修改即时生效</p>
            </div>
          </div>
          <button type="button" className="page-reset-button" onClick={() => setConfirmReset(true)}>
            <span className="remix ri-restart-line"></span>
            恢复默认
          </button>
        </div>
      </div>

      {/* 外观主题 */}
      <div className="settings-section">
        <div className="settings-section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>外观主题</span>
          {/* 设置弹框里顶部 page-header-card 是隐藏的，恢复默认按钮也跟着看不见；
              这里在可见区域补一个同功能入口。 */}
          <button
            type="button"
            className="page-reset-button"
            onClick={() => setConfirmReset(true)}
            style={{ marginLeft: 'auto', height: 32, padding: '0 12px', fontSize: 12 }}
          >
            <span className="remix ri-restart-line"></span>
            恢复默认
          </button>
        </div>
        <div className="theme-group">
          {THEME_OPTIONS.map(t => (
            <div
              key={t.id}
              className={`theme-preview-card${theme === t.id ? ' active' : ''}`}
              onClick={() => u('theme', t.id)}
            >
              {theme === t.id && <span className="remix theme-card-check ri-check-line"></span>}
              <div className="theme-preview-thumb" style={{ backgroundColor: t.previewBg }}>
                <div className="theme-thumb-topbar" style={{ backgroundColor: t.topbar }}></div>
                <div className="theme-thumb-content" style={{ backgroundColor: t.content }}></div>
              </div>
              <div className="theme-preview-info">
                <div className="theme-preview-name">{t.name}</div>
                <div className="theme-preview-desc">{t.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 内容主题：编辑区/预览/阅读模式共用的文档调色板 */}
      <div className="settings-section">
        <div className="settings-section-title">
          <span>内容主题</span>
        </div>
        <div className="theme-group">
          {CONTENT_THEME_OPTIONS.map(t => (
            <div
              key={t.id}
              className={`theme-preview-card${contentTheme === t.id ? ' active' : ''}`}
              onClick={() => u('contentTheme', t.id)}
            >
              {contentTheme === t.id && <span className="remix theme-card-check ri-check-line"></span>}
              <div className="theme-preview-thumb" style={{ backgroundColor: t.bg }} />
              <div className="theme-preview-info">
                <div className="theme-preview-name">{t.name}</div>
                <div className="theme-preview-desc">{t.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 强调色 */}
      <div className="settings-section">
        <div className="settings-section-title">
          <span>强调色</span>
        </div>
        <div className="accent-group">
          {ACCENT_PRESETS.map(p => (
            <div
              key={p.id}
              className="accent-item"
              onClick={() => u('accentColor', p.id)}
            >
              <div className={`accent-circle${accent === p.id ? ' current' : ''}`} style={{ backgroundColor: p.color }}>
                {accent === p.id && <span className="remix accent-check-icon ri-check-line"></span>}
              </div>
              <div className={`accent-name${accent === p.id ? ' current' : ''}`}>{p.name}</div>
            </div>
          ))}
          {/* 自定义色：保留 lzeditor 原有的取色能力，样式与预设色盘统一 */}
          <label className="accent-item" title="自定义颜色">
            <div
              className={`accent-circle accent-circle-custom${isCustomAccent ? ' active' : ''}`}
              style={isCustomAccent ? { backgroundColor: accent } : undefined}
            >
              <input
                type="color"
                value={getAccentColor(accent)}
                onChange={e => u('accentColor', e.target.value)}
              />
              <span className={`remix ${isCustomAccent ? 'accent-check-icon ri-check-line' : 'accent-plus-icon ri-add-line'}`}></span>
            </div>
            <div className={`accent-name${isCustomAccent ? ' current' : ''}`}>自定义</div>
          </label>
        </div>
      </div>

      {/* 导航布局 */}
      <div className="settings-section">
        <div className="settings-section-title">
          <span>导航布局</span>
        </div>
        <div className="layout-group">
          {LAYOUT_OPTIONS.map(l => (
            <div
              key={l.id}
              className={`layout-card${navMode === l.id ? ' active' : ''}`}
              onClick={() => changeLayout(l.id)}
            >
              {navMode === l.id && <span className="remix layout-card-check ri-check-line"></span>}
              <div className="layout-preview">
                {l.id === 'top' ? <TopBarMockup /> : <SidebarMockup />}
              </div>
              <div className="layout-info">
                <div className="layout-name">{l.name}</div>
                <div className="layout-desc">{l.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <UiModal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        icon="ri-restart-line"
        title="恢复默认设置"
        width={460}
        footer={
          <>
            <UiButton variant="ghost" onClick={() => setConfirmReset(false)}>取消</UiButton>
            <UiButton onClick={resetAll}>恢复默认</UiButton>
          </>
        }
      >
        <p style={{ padding: '4px 0 12px', fontSize: 13, color: 'var(--color-text-body)' }}>
          将重置主题、强调色、布局、编辑器与符号拼写等全部设置；API Key 与当前模型会保留。
        </p>
      </UiModal>
    </div>
  )
}

/** 顶栏布局示意：顶栏（品牌 + 模块 + 右侧动作）+ 内容区 */
function TopBarMockup() {
  return (
    <div className="mockup-topbar">
      <div className="mockup-mock-header">
        <div className="mockup-brand">
          <span className="mockup-brand-dot"></span>
          <span className="mockup-brand-text"></span>
          <span className="mockup-brand-text muted"></span>
        </div>
        <div className="mockup-modules">
          <span className="mockup-module" style={{ background: 'var(--color-primary)' }}></span>
          <span className="mockup-module" style={{ background: ACCENT_PRESETS[1].color }}></span>
          <span className="mockup-module" style={{ background: ACCENT_PRESETS[2].color }}></span>
          <span className="mockup-module" style={{ background: ACCENT_PRESETS[3].color }}></span>
          <span className="mockup-module" style={{ background: 'var(--color-primary)' }}></span>
        </div>
        <div className="mockup-actions">
          <span className="mockup-action-dot"></span>
          <span className="mockup-action-dot"></span>
        </div>
      </div>
      <div className="mockup-body">
        <div className="mockup-main"></div>
      </div>
    </div>
  )
}

/** 侧边栏布局示意：左侧竖列 + 右侧（顶栏 + 内容区） */
function SidebarMockup() {
  return (
    <div className="mockup-sidebar">
      <div className="mockup-side-nav">
        <span className="mockup-side-mod" style={{ background: ACCENT_PRESETS[1].color }}></span>
        <span className="mockup-side-mod" style={{ background: 'var(--color-primary)' }}></span>
        <span className="mockup-side-mod" style={{ background: ACCENT_PRESETS[2].color }}></span>
        <span className="mockup-side-mod" style={{ background: ACCENT_PRESETS[3].color }}></span>
        <span className="mockup-side-mod" style={{ background: ACCENT_PRESETS[4].color }}></span>
      </div>
      <div className="mockup-side-area">
        <div className="mockup-mock-header">
          <div className="mockup-brand">
            <span className="mockup-brand-dot"></span>
            <span className="mockup-brand-text"></span>
            <span className="mockup-brand-text muted"></span>
          </div>
          <div className="mockup-actions">
            <span className="mockup-action-dot"></span>
            <span className="mockup-action-dot"></span>
          </div>
        </div>
        <div className="mockup-body">
          <div className="mockup-main"></div>
        </div>
      </div>
    </div>
  )
}

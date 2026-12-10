import React, { useEffect, useRef, useState } from 'react'
import { render as emailRender, lightTheme, darkTheme, type RenderOptions, type Theme } from 'emailmd'
import { useSettingsStore } from '../../store/settingsStore'
import { getEmailTemplate, EMAIL_LAYOUTS, EMAIL_TEMPLATES, type EmailLayoutId, type EmailTemplate } from '../../services/emailTemplates'
import { silentError } from '../../utils/silentError'
import { UiSelect } from '../ui'

/**
 * 布局 × 模板 → emailmd render 选项：
 * - 选中模板时：模板风格（dark ? darkTheme : lightTheme + 主题覆盖）为主，
 *   布局只追加列宽（narrow/wide）；模板排版优先。
 * - 未选模板时：完全由布局决定（浅色默认/窄版/宽版/深色/自动深色）。
 * 只有这里（懒加载 chunk）才 import emailmd。
 */
function buildRenderOptions(layout: string, tpl?: EmailTemplate): RenderOptions {
  const width = layout === 'narrow' ? '480px' : layout === 'wide' ? '720px' : ''
  if (tpl) {
    const base: Theme = tpl.dark ? darkTheme : lightTheme
    return { theme: { ...base, ...(tpl.theme as Partial<Theme>), ...(width ? { contentWidth: width } : {}) } }
  }
  switch (layout as EmailLayoutId) {
    case 'dark': return { theme: { ...darkTheme, ...(width ? { contentWidth: width } : {}) } }
    case 'auto': return width ? { darkTheme: true, theme: { ...lightTheme, contentWidth: width } } : { darkTheme: true }
    case 'narrow': return { theme: { ...lightTheme, contentWidth: '480px' } }
    case 'wide': return { theme: { ...lightTheme, contentWidth: '720px' } }
    case 'default':
    default: return {}
  }
}

export interface EmailPreviewProps {
  /** 当前文档的 markdown 源码（由 App 传入 editorMd）。 */
  md: string
  /** 退出邮件模式（关闭按钮触发）。 */
  onClose: () => void
}

/**
 * 邮件模式右侧「邮件样式」面板（#email-mode）。
 *
 * 顶部一排依次为：邮件布局（下拉）、常用模板（下拉）、关闭按钮（图标，同即时预览）。
 * 下方是 emailmd 渲染出的邮件安全 HTML（iframe srcDoc，隔离邮件内部样式）。
 * 常用模板 = 排版风格：选中只切换渲染主题（套在当前正文上），不改动编辑器内容。
 */
export const EmailPreview: React.FC<EmailPreviewProps> = ({ md, onClose }) => {
  const emailLayout = useSettingsStore(s => s.emailLayout || 'default')
  const emailTemplate = useSettingsStore(s => s.emailTemplate || '')
  const updateSetting = useSettingsStore(s => s.updateSetting)

  const [html, setHtml] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const seqRef = useRef(0)

  // MJML 编译偏重：md / 布局 / 模板变化做 300ms 防抖再渲染。
  useEffect(() => {
    if (!md.trim()) { setHtml(''); setBusy(false); return }
    const seq = ++seqRef.current
    setBusy(true)
    setErr('')
    const t = setTimeout(async () => {
      try {
        const out = await emailRender(md, buildRenderOptions(emailLayout, emailTemplate ? getEmailTemplate(emailTemplate) : undefined))
        if (seq === seqRef.current) setHtml(out.html)
      } catch (e) {
        if (seq === seqRef.current) { setErr(String((e as { message?: string })?.message || e)); setHtml(''); silentError('邮件渲染失败', e) }
      } finally {
        if (seq === seqRef.current) setBusy(false)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [md, emailLayout, emailTemplate])

  /** 选中常用模板 = 切换排版（渲染选项），正文内容不动。 */
  const applyTemplate = (id: string) => {
    updateSetting('emailTemplate', id)
  }

  return (
    <div className="email-mode-pane">
      {/* 顶部一排：邮件布局 / 常用模板 / 关闭（图标，同即时预览关闭按钮） */}
      <div className="email-mode-toolbar">
        <div className="email-mode-field">
          <span className="email-mode-field-label">邮件布局</span>
          <UiSelect
            size="sm"
            value={emailLayout}
            onChange={v => updateSetting('emailLayout', v)}
            options={EMAIL_LAYOUTS.map(l => ({ value: l.id, label: l.label, desc: l.desc }))}
          />
        </div>
        <div className="email-mode-field">
          <span className="email-mode-field-label">常用模板</span>
          <UiSelect
            size="sm"
            value={emailTemplate}
            onChange={applyTemplate}
            options={[
              { value: '', label: '未套用（跟随布局）' },
              ...EMAIL_TEMPLATES.map(t => ({ value: t.id, label: t.label, desc: t.desc })),
            ]}
          />
        </div>
        <button
          type="button"
          className="sidebar-close-btn email-mode-close"
          title="关闭邮件模式"
          aria-label="关闭邮件模式"
          onClick={onClose}
        >
          <span className="remix ri-close-line"></span>
        </button>
      </div>

      {/* 邮件预览区：emailmd 输出的完整 HTML 文档走 iframe，隔离其内部 <style> */}
      <div className="email-mode-preview">
        {err ? (
          <div className="email-mode-empty email-mode-empty--error">
            <span className="remix ri-error-warning-line"></span>
            <span>邮件渲染失败：{err}</span>
          </div>
        ) : html ? (
          <iframe className="email-mode-iframe" title="邮件预览" srcDoc={html} />
        ) : (
          <div className="email-mode-empty">
            <span className="remix ri-mail-line"></span>
            <span>{busy ? '正在渲染邮件…' : '暂无内容，请先编辑文档'}</span>
          </div>
        )}
      </div>
    </div>
  )
}

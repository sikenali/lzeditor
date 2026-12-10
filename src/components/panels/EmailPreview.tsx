import React, { useEffect, useRef, useState } from 'react'
import { render as emailRender, lightTheme, darkTheme, type RenderOptions, type Theme } from 'emailmd'
import { useSettingsStore } from '../../store/settingsStore'
import { useEditorStore } from '../../store/editorStore'
import { getEditorFacade } from '../editor/facade/registry'
import { getEmailTemplate, EMAIL_LAYOUTS, EMAIL_TEMPLATES, type EmailLayoutId } from '../../services/emailTemplates'
import { mdToHtml } from '../../utils/mdToHtml'
import { saveDocBody } from '../../utils/docSource'
import { silentError } from '../../utils/silentError'
import { UiSelect, UiButton } from '../ui'

/** 布局 id → emailmd render 选项。只有这里（懒加载 chunk）才 import emailmd。 */
function layoutToOptions(id: string): RenderOptions {
  switch (id as EmailLayoutId) {
    case 'narrow': return { theme: { ...lightTheme, contentWidth: '480px' } }
    case 'wide': return { theme: { ...lightTheme, contentWidth: '720px' } }
    case 'dark': return { theme: darkTheme as Theme }
    case 'auto': return { darkTheme: true }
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
 * 顶部自上而下依次为：邮件布局（下拉）、常用模板（下拉）、关闭按钮。
 * 下方是 emailmd 渲染出的邮件安全 HTML（iframe srcDoc，隔离邮件内部样式）。
 * 选中模板会整篇替换当前文档正文，右侧随即重渲染。
 */
export const EmailPreview: React.FC<EmailPreviewProps> = ({ md, onClose }) => {
  const emailLayout = useSettingsStore(s => s.emailLayout || 'default')
  const emailTemplate = useSettingsStore(s => s.emailTemplate || '')
  const updateSetting = useSettingsStore(s => s.updateSetting)

  const [html, setHtml] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const seqRef = useRef(0)

  // MJML 编译偏重：md / 布局变化做 300ms 防抖再渲染，换布局立即重渲。
  useEffect(() => {
    if (!md.trim()) { setHtml(''); setBusy(false); return }
    const seq = ++seqRef.current
    setBusy(true)
    setErr('')
    const t = setTimeout(async () => {
      try {
        const out = await emailRender(md, layoutToOptions(emailLayout))
        if (seq === seqRef.current) setHtml(out.html)
      } catch (e) {
        if (seq === seqRef.current) { setErr(String((e as { message?: string })?.message || e)); setHtml(''); silentError('邮件渲染失败', e) }
      } finally {
        if (seq === seqRef.current) setBusy(false)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [md, emailLayout])

  /** 选中常用模板：整篇替换当前文档正文（编辑器 + 文档存储同步），右侧随即重渲染。 */
  const applyTemplate = (id: string) => {
    updateSetting('emailTemplate', id)
    const tpl = getEmailTemplate(id)
    if (!tpl) return
    const st = useEditorStore.getState()
    const docId = st.activeDocId
    // 邮件模式必然有活动文档（emailActive 已校验 activeDocId）；兜底新建一篇承载。
    const targetId = docId ?? st.createDoc()
    let htmlOut = ''
    try { htmlOut = mdToHtml(tpl.markdown) } catch { /* 正文已写入，html 兜底留空 */ }
    // 与 resetDocContent 同构：facade.setText 整篇载入编辑器，store 落 docsMd/mdContent/html。
    getEditorFacade()?.setText(tpl.markdown)
    st.updateDoc({ md: tpl.markdown, html: htmlOut, docsMd: { [targetId]: tpl.markdown } })
    try { saveDocBody(targetId, tpl.markdown, htmlOut) } catch (e) { silentError('模板落盘失败', e) }
  }

  return (
    <div className="email-mode-pane">
      {/* 顶部：邮件布局 / 常用模板 / 关闭按钮，自上而下 */}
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
            placeholder="选择模板并载入当前文档"
            options={EMAIL_TEMPLATES.map(t => ({ value: t.id, label: t.label, desc: t.desc }))}
          />
        </div>
        <div className="email-mode-field email-mode-field--close">
          <UiButton variant="ghost" size="sm" icon="ri-close-line" onClick={onClose}>
            关闭邮件模式
          </UiButton>
        </div>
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
            <span>{busy ? '正在渲染邮件…' : '暂无内容，请先编辑文档或选择模板'}</span>
          </div>
        )}
      </div>
    </div>
  )
}

import React, { useEffect, useRef, useState } from 'react'
import { useAIStore } from '../../store/aiStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useAI } from '../../hooks/useAI'
import { getEditorFacade } from './facade/registry'
import { AI_MODES, AI_MODE_ORDER, QUICK_ACTIONS } from '../../shared/aiModes'
import { mdToHtml } from '../../utils/mdToHtml'
import { UiSwitch } from '../ui'
import type { AIAction, ChatEntry } from '../../shared/types'

/** 选区提示只展示开头，完整内容留在 title 里。 */
function summarizeSelection(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > 80 ? `${flat.slice(0, 80)}…` : flat
}

interface AssistantCardProps {
  msg: ChatEntry
  actionable: boolean
  onApply: () => void
  onUndo: () => void
  onCopy: () => void
}

function AssistantCard({ msg, actionable, onApply, onUndo, onCopy }: AssistantCardProps) {
  const status = msg.status ?? 'done'

  return (
    <div className={`ai-chat-assistant-card ai-chat-assistant-card--${status}`}>
      <div className="ai-chat-assistant-meta">
        <span className={`remix ${AI_MODES[msg.mode].icon}`}></span>
        <span>{AI_MODES[msg.mode].label}</span>
        {msg.action && (
          <span className="ai-chat-action-badge">{QUICK_ACTIONS.find(a => a.id === msg.action)?.label ?? msg.action}</span>
        )}
        {status === 'applied' && <span className="ai-chat-applied-badge">已应用</span>}
      </div>

      {status === 'streaming' ? (
        <div className="ai-chat-reply ai-chat-reply--streaming">
          {msg.content}
          <span className="ai-chat-cursor" aria-hidden="true"></span>
        </div>
      ) : status === 'error' ? (
        <div className="ai-chat-error">
          <span className="remix ri-error-warning-line"></span>
          {msg.error || '请求失败'}
        </div>
      ) : status === 'idle' ? (
        <div className="ai-chat-reply ai-chat-reply--empty" role="status" aria-label="已停止生成"></div>
      ) : (
        <div
          className="ai-chat-reply"
          dangerouslySetInnerHTML={{ __html: mdToHtml(msg.content) }}
        />
      )}

      {actionable && (status === 'done' || status === 'applied') && (
        <div className="ai-chat-actions">
          {status === 'done' && (
            <button className="ai-chat-action ai-chat-action--primary" onClick={onApply}>
              应用到文档
            </button>
          )}
          <button className="ai-chat-action" onClick={onUndo}>
            撤销
          </button>
          <button className="ai-chat-action" onClick={onCopy}>
            复制
          </button>
        </div>
      )}
    </div>
  )
}

export const AIPanel: React.FC = () => {
  const panelVisible = useAIStore(s => s.panelVisible)
  const mode = useAIStore(s => s.mode)
  const messages = useAIStore(s => s.messages)
  const panelInput = useAIStore(s => s.panelInput)
  const panelStatus = useAIStore(s => s.panelStatus)
  const panelSelectedText = useAIStore(s => s.panelSelectedText)
  const { send, isStreaming, stop, applyToDoc, undo, copyOutput } = useAI()

  // ── 模型选择：列出已添加模型（本地持久化），勾选启停、点击选中当前模型（优化 #54）──
  const apiKeys = useSettingsStore(s => s.apiKeys)
  const selectedModelId = useSettingsStore(s => s.selectedModelId)
  const setSelectedModelId = useSettingsStore(s => s.setSelectedModelId)
  const toggleApiKey = useSettingsStore(s => s.toggleApiKey)
  const models = apiKeys || []
  const activeModel = models.find(k => k.id === selectedModelId && k.enabled && k.key)

  /** 当前选中的快捷动作（覆盖默认 action）。 */
  const [selectedAction, setSelectedAction] = useState<AIAction>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // 流态有两个来源：hook 内部状态 + store 的 thinking 标记
  const streaming = isStreaming || panelStatus === 'thinking'

  // 切换模式时清掉旧动作选择
  useEffect(() => {
    setSelectedAction(null)
  }, [mode])

  // 打开面板即读选区，保证每次都是最新上下文
  useEffect(() => {
    if (!panelVisible) return
    const facade = getEditorFacade()
    if (!facade) {
      useAIStore.getState().setSelectedText('')
      return
    }
    const range = facade.getSelection()
    if (!range || range.from >= range.to) {
      useAIStore.getState().setSelectedText('')
      return
    }
    useAIStore.getState().setSelectedText(facade.getText().slice(range.from, range.to))
  }, [panelVisible])

  // 自动聚焦输入框
  useEffect(() => {
    if (panelVisible) inputRef.current?.focus()
  }, [panelVisible])

  // Escape 关闭面板
  useEffect(() => {
    if (!panelVisible) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useAIStore.getState().hidePanel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [panelVisible])

  // 新消息 / 流式增量后贴底
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, streaming])

  if (!panelVisible) return null

  // 最后一条可操作 assistant 回复（有 done/applied 状态）
  const lastActionableId = [...messages]
    .reverse()
    .find(m => m.role === 'assistant' && (m.status === 'done' || m.status === 'applied'))
    ?.id

  const submit = () => {
    const input = useAIStore.getState().panelInput.trim()
    if (!input || streaming) return
    // 清空输入框后立即发送（避免重复提交）
    useAIStore.getState().setPanelInput('')
    setSelectedAction(null)
    void send(input, selectedAction ?? undefined)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <aside className="ai-chat-panel" aria-label="AI 助手">
      {/* ── 头部 ── */}
      <div className="ai-chat-header">
        <div className="ai-chat-title">
          <span className="remix ri-sparkling-line"></span>
          AI 助手
        </div>
        <button
          className="ai-chat-close"
          onClick={() => useAIStore.getState().hidePanel()}
          title="关闭"
          aria-label="关闭 AI 面板"
        >
          <span className="remix ri-close-line"></span>
        </button>
      </div>

      {/* ── 快捷动作行（6 个 tag）：置于模式标签上方，直接表达意图 ── */}
      <div className="ai-chat-quick-actions">
        {QUICK_ACTIONS.map(({ id, label, icon }) => (
          <button
            key={id}
            type="button"
            className={`ai-chat-quick-tag${selectedAction === id ? ' active' : ''}`}
            onClick={() => setSelectedAction(cur => (cur === id ? null : id))}
            title={`${label}：对选中文字或光标处执行「${label}」操作`}
          >
            <span className={`remix ${icon}`}></span>
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ── 模型选择（列出已添加模型，勾选启停 + 点击选中当前模型）── */}
      {models.length > 0 && (
        <div className="ai-chat-models" role="listbox" aria-label="选择模型">
          <span className="ai-chat-models-label">
            <span className="remix ri-robot-2-line"></span>
            模型{activeModel ? `：${activeModel.modelName || activeModel.model}` : ''}
          </span>
          <div className="ai-chat-models-list">
            {models.map(k => (
              <label
                key={k.id}
                role="option"
                aria-selected={selectedModelId === k.id}
                className={`ai-chat-model${selectedModelId === k.id ? ' active' : ''}${k.enabled && k.key ? '' : ' disabled'}`}
                onClick={() => k.enabled && k.key && setSelectedModelId(k.id)}
                title={`${k.provider} · ${k.modelName || k.model}`}
              >
                <UiSwitch size="sm" checked={k.enabled} onChange={() => toggleApiKey(k.id)} />
                <span className="ai-chat-model-name">{k.modelName || k.model}</span>
                <span className="ai-chat-model-provider">{k.provider}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      {models.length === 0 && (
        <div className="ai-chat-models ai-chat-models--empty">
          <span className="ai-chat-models-label">
            <span className="remix ri-robot-2-line"></span>
            暂无模型，请到「设置 → 模型管理」添加
          </span>
        </div>
      )}

      {/* ── 模式切换（写/审校/创作/研究）── */}
      <div className="ai-chat-modes" role="tablist" aria-label="AI 模式">
        {AI_MODE_ORDER.map(m => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            className={`ai-chat-mode ${mode === m ? 'active' : ''}`}
            onClick={() => useAIStore.getState().setMode(m)}
          >
            <span className={`remix ${AI_MODES[m].icon}`}></span>
            {AI_MODES[m].label}
          </button>
        ))}
      </div>

      {/* ── 消息列表 ── */}
      <div className="ai-chat-messages" ref={listRef}>
        {messages.length === 0 && (
          <div className="ai-chat-empty">
            <span className="remix ri-chat-3-line"></span>
            <p>开始一段对话：先点击上方动作标签或直接输入，点击发送即可。</p>
          </div>
        )}
        {messages.map(msg => (
          msg.role === 'user' ? (
            <div key={msg.id} className="ai-chat-user-bubble">
              <div className="ai-chat-user-text">{msg.content}</div>
              <span className="ai-chat-mode-tag">{AI_MODES[msg.mode].label}</span>
              {msg.action && (
                <span className="ai-chat-action-tag">
                  {QUICK_ACTIONS.find(a => a.id === msg.action)?.label ?? msg.action}
                </span>
              )}
            </div>
          ) : (
            <AssistantCard
              key={msg.id}
              msg={msg}
              actionable={msg.id === lastActionableId}
              onApply={applyToDoc}
              onUndo={undo}
              onCopy={copyOutput}
            />
          )
        ))}
      </div>

      {/* ── 输入区 ── */}
      <div className="ai-chat-composer">
        <div className="ai-chat-input-row">
          <textarea
            ref={inputRef}
            className="ai-chat-input"
            value={panelInput}
            onChange={e => useAIStore.getState().setPanelInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={AI_MODES[mode].hint}
            rows={3}
          />
          {streaming ? (
            <button className="ai-chat-stop" onClick={stop} title="停止生成">
              <span className="remix ri-stop-fill"></span>
              停止
            </button>
          ) : (
            <button
              className="ai-chat-send"
              onClick={submit}
              disabled={!panelInput.trim()}
              title="发送（Enter）"
              aria-label="发送"
            >
              <span className="remix ri-send-plane-fill"></span>
            </button>
          )}
        </div>

        {panelSelectedText && (
          <div className="ai-chat-context" title={panelSelectedText}>
            <span className="remix ri-text"></span>
            选区：{summarizeSelection(panelSelectedText)}
          </div>
        )}
      </div>
    </aside>
  )
}

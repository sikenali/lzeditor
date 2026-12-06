import type { AIMode, AIAction } from './types'

export const AI_MODES: Record<AIMode, { label: string; icon: string; hint: string; defaultAction: AIAction }> = {
  write:    { label: '写作', icon: 'ri-pen-nib-line',  hint: '选中文字可改写或润色…', defaultAction: 'rewrite' },
  review:   { label: '审校', icon: 'ri-eye-2-line',    hint: '选中文字可摘要或提问…', defaultAction: 'summarize' },
  create:   { label: '创作', icon: 'ri-sparkling-line', hint: '续写或起草新内容…',       defaultAction: 'continue' },
  research: { label: '研究', icon: 'ri-search-line',    hint: '基于上下文提问…',         defaultAction: 'question' },
}

/** 快捷动作：与 mode 完全解耦；选一个会覆盖本次的 defaultAction */
export const QUICK_ACTIONS: Array<{ id: AIAction; label: string; icon: string }> = [
  { id: 'rewrite',  label: '改写',  icon: 'ri-edit-line'     },
  { id: 'polish',   label: '润色',  icon: 'ri-brush-line'    },
  { id: 'continue', label: '续写',  icon: 'ri-arrow-down-line' },
  { id: 'summarize',label: '摘要',  icon: 'ri-subtract-line' },
  { id: 'translate',label: '翻译',  icon: 'ri-translate-2'   },
  { id: 'question', label: '提问',  icon: 'ri-question-line' },
]

export const AI_MODE_ORDER: AIMode[] = ['write', 'review', 'create', 'research']

import type { EditorFacade, FacadeSelection } from '../components/editor/facade/EditorFacade'
import type { AIAction, ApplyRecord } from '../shared/types'

/** 流式游标：跨 send/applyToDoc 共享（见 useAI 内 streamRef）。 */
export interface AIStreamState {
  active: boolean
  stale: boolean
  anchor: FacadeSelection | null
  expectedRev: number
  originalText: string
  insertStart: number
  totalLen: number
}

export interface ApplyPlan {
  record: Omit<ApplyRecord, 'id' | 'timestamp'>
  /** 是否已写入文档（false 表示 stale/事务失败仅登记，未覆盖用户内容）。 */
  wrote: boolean
}

/**
 * 计算「应用 AI 输出到文档」的写入计划（facade 必传；无 facade 由调用方短路）。
 *
 * @param sendAnchorOverride 发送时的选区快照；非流式路径用它替代当前选区定位，
 *   防止面板失焦后光标移走导致 anchor=null。
 */
export function planApply(
  facade: EditorFacade,
  s: AIStreamState,
  output: string,
  action: AIAction,
  sendAnchorOverride?: FacadeSelection | null,
): ApplyPlan {
  if (s.active && s.totalLen > 0) {
    const appliedText = s.stale ? output.slice(0, s.totalLen) : output
    return {
      wrote: false,
      record: {
        action,
        originalText: s.originalText,
        newText: appliedText,
        position: { from: s.insertStart, to: s.insertStart + s.totalLen },
      },
    }
  }
  // stale 首 chunk：绝不能覆盖用户在流式期间的编辑
  if (s.stale) {
    return {
      wrote: false,
      record: {
        action,
        originalText: s.originalText,
        newText: '',
        position: { from: s.insertStart, to: s.insertStart },
      },
    }
  }
  // 非流式写入：优先用发送时的选区快照（避免面板失焦后光标移走导致 anchor=null）
  const range = sendAnchorOverride ?? facade.getSelection()
  const from = range ? range.from : facade.getText().length
  const to = range ? range.to : from
  const original = facade.getText().slice(from, to)
  try {
    facade.replaceRange(from, to, output)
  } catch {
    // 选区越界/事务失败：不写入，仅登记空应用（避免未捕获崩溃）
    return {
      wrote: false,
      record: { action, originalText: original, newText: '', position: { from, to } },
    }
  }
  return {
    wrote: true,
    record: { action, originalText: original, newText: output, position: { from, to: from + output.length } },
  }
}

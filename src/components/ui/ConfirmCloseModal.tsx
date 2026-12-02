import React from 'react'
import { UiModal, UiButton } from '../ui'

export interface ConfirmCloseModalProps {
  open: boolean
  onSaveAndClose: () => void
  onCancel: () => void
}

/**
 * 关闭未保存文档前的确认弹窗（#70）。
 * 标签栏关闭与主窗口关闭共用：提示【关闭文档之前需要保存】，提供「保存并关闭 / 取消」。
 */
export const ConfirmCloseModal: React.FC<ConfirmCloseModalProps> = ({ open, onSaveAndClose, onCancel }) => (
  <UiModal
    open={open}
    onClose={onCancel}
    icon="ri-save-line"
    title="关闭文档之前需要保存"
    width={420}
    footer={
      <>
        <UiButton variant="outline" onClick={onCancel}>取消</UiButton>
        <UiButton variant="primary" icon="ri-save-line" onClick={onSaveAndClose}>保存并关闭</UiButton>
      </>
    }
  >
    <div className="confirm-close-body">当前文档有未保存的改动，关闭前请先保存。</div>
  </UiModal>
)

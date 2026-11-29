import { Modal } from './Modal'

interface ConfirmDialogProps {
  isOpen: boolean
  title: string
  description: string
  cancelLabel: string
  confirmLabel: string
  /** Shown on the confirm button while the action runs, for example "Signing out…". */
  busyConfirmLabel?: string
  tone?: 'primary' | 'danger'
  error?: string
  isBusy: boolean
  /** Disables only the confirm button, for example while offline; cancelling still works. */
  isConfirmDisabled?: boolean
  onCancel: () => void
  onConfirm: () => void
}

/** Asks before a consequential action. It can't be dismissed while the action is running. */
export const ConfirmDialog = ({
  isOpen,
  title,
  description,
  cancelLabel,
  confirmLabel,
  busyConfirmLabel,
  tone = 'primary',
  error = '',
  isBusy,
  isConfirmDisabled = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) => (
  <Modal
    isOpen={isOpen}
    title={title}
    description={description}
    onClose={() => {
      if (!isBusy) onCancel()
    }}
  >
    {error && (
      <p className="error mb-3" role="alert">
        {error}
      </p>
    )}
    <div className="flex justify-end gap-2">
      <button className="button-quiet" disabled={isBusy} onClick={onCancel}>
        {cancelLabel}
      </button>
      <button
        className={tone === 'danger' ? 'button-danger' : 'button-primary'}
        disabled={isBusy || isConfirmDisabled}
        onClick={onConfirm}
      >
        {isBusy && busyConfirmLabel ? busyConfirmLabel : confirmLabel}
      </button>
    </div>
  </Modal>
)

import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useId, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'

import { useVisualViewport } from '../hooks/useVisualViewport'

interface ModalProps {
  title: string
  description?: string
  headerAction?: ReactNode
  isTitleHidden?: boolean
  hasDisplayTitle?: boolean
  hasCloseButton?: boolean
  hasInsetScrollArea?: boolean
  isOpen: boolean
  onClose: () => void
  restoreFocusRef?: RefObject<HTMLElement | null>
  children: ReactNode
}

export const Modal = ({
  title,
  description,
  headerAction,
  isTitleHidden = false,
  hasDisplayTitle = false,
  hasCloseButton = true,
  hasInsetScrollArea = false,
  isOpen,
  onClose,
  restoreFocusRef,
  children,
}: ModalProps) => {
  const descriptionId = useId()
  const returnFocusRef = useRef<HTMLElement | null>(null)
  useVisualViewport(isOpen)
  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content
          className="modal-content"
          aria-describedby={description ? descriptionId : undefined}
          onOpenAutoFocus={() => {
            returnFocusRef.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const target = restoreFocusRef?.current ?? returnFocusRef.current
            target?.focus()
          }}
        >
          {!isTitleHidden || hasCloseButton || headerAction ? (
            <div
              className={`modal-header ${isTitleHidden && !headerAction ? 'justify-end' : 'justify-between'}`}
            >
              <Dialog.Title
                className={
                  isTitleHidden
                    ? 'sr-only'
                    : hasDisplayTitle
                      ? 'font-display text-xl min-[390px]:text-2xl font-bold'
                      : 'text-xl font-semibold'
                }
              >
                {title}
              </Dialog.Title>
              {headerAction}
              {hasCloseButton && (
                <Dialog.Close className="icon-button" aria-label="Close dialog">
                  <X size={20} />
                </Dialog.Close>
              )}
            </div>
          ) : (
            <Dialog.Title className="sr-only">{title}</Dialog.Title>
          )}
          <div className={`modal-body ${hasInsetScrollArea ? 'is-inset' : ''}`}>
            {description && (
              <Dialog.Description id={descriptionId} className="text-muted mb-5">
                {description}
              </Dialog.Description>
            )}
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

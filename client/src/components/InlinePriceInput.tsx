import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'

import { formatPriceInput, parsePrice } from '../lib/prices'

interface InlinePriceInputProps {
  formId: string
  itemName: string
  priceCents: number | undefined
  unitLabel: string
  onSave: (priceCents: number | undefined) => Promise<boolean>
  onClose: (shouldRestoreFocus: boolean) => void
}

// Follows InlineNameInput: Enter, a submit button tied to `formId`, or leaving the field saves;
// Escape cancels. An unchanged price closes without saving, and a blank one removes the price.
export const InlinePriceInput = ({
  formId,
  itemName,
  priceCents,
  unitLabel,
  onSave,
  onClose,
}: InlinePriceInputProps) => {
  const [text, setText] = useState(formatPriceInput(priceCents))
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const isSavingRef = useRef(false)
  // Unmounting a focused input can fire a late blur; this keeps it from saving a second time.
  const isClosedRef = useRef(false)
  const errorId = `${formId}-error`
  useEffect(() => {
    inputRef.current?.select()
  }, [])
  const close = (shouldRestoreFocus: boolean) => {
    isClosedRef.current = true
    onClose(shouldRestoreFocus)
  }
  const handleCommit = async (shouldRestoreFocus: boolean) => {
    if (isSavingRef.current || isClosedRef.current) return
    const parsed = parsePrice(text)
    if (!parsed.isValid) {
      setError(parsed.error)
      if (shouldRestoreFocus) inputRef.current?.focus()
      return
    }
    setError('')
    if (parsed.priceCents === priceCents) {
      close(shouldRestoreFocus)
      return
    }
    isSavingRef.current = true
    const isSaved = await onSave(parsed.priceCents)
    isSavingRef.current = false
    if (isSaved) close(shouldRestoreFocus)
    else inputRef.current?.focus()
  }
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void handleCommit(true)
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && !isSavingRef.current) {
      event.preventDefault()
      close(true)
    }
  }
  return (
    <form id={formId} className="inline-price-form" onSubmit={handleSubmit}>
      <span className="inline-price-name" aria-hidden="true">
        {itemName}
      </span>
      <span className="price-input">
        <span className="price-input-symbol" aria-hidden="true">
          $
        </span>
        <input
          ref={inputRef}
          autoFocus
          className="inline-name-input"
          inputMode="decimal"
          enterKeyHint="done"
          maxLength={12}
          autoComplete="off"
          placeholder="0.00"
          data-1p-ignore
          aria-label={`Price for ${itemName}, ${unitLabel}`}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => void handleCommit(false)}
        />
      </span>
      {error && (
        <p id={errorId} className="inline-price-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

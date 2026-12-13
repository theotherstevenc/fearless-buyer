import { Check, ChevronDown, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useRepeatPress } from '../hooks/useRepeatPress'
import { UNIT_LABELS, UNIT_NAMES } from '../lib/amounts'
import { UNITS, unitSchema } from '../schemas/models'
import type { Amount } from '../schemas/models'

interface AmountEditorProps {
  itemName: string
  initialAmount: Amount
  onSave: (amount: Amount) => void
  /** `shouldRestoreFocus` is false when the user tapped elsewhere on the page. */
  onCancel: (shouldRestoreFocus: boolean) => void
}

/** Replaces a catalog row's content, at the same height, while its usual amount is being set. */
export const AmountEditor = ({ itemName, initialAmount, onSave, onCancel }: AmountEditorProps) => {
  const [quantity, setQuantity] = useState(initialAmount.quantity)
  const [unit, setUnit] = useState(initialAmount.unit)
  const hasChanged = quantity !== initialAmount.quantity || unit !== initialAmount.unit
  const editorRef = useRef<HTMLDivElement>(null)
  const increaseRef = useRef<HTMLButtonElement>(null)
  const decrease = useRepeatPress(() => setQuantity((value) => Math.max(1, value - 1)))
  const increase = useRepeatPress(() => setQuantity((value) => value + 1))
  const cancelRef = useRef(onCancel)
  useEffect(() => {
    cancelRef.current = onCancel
  }, [onCancel])

  useEffect(() => {
    increaseRef.current?.focus()
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !editorRef.current?.contains(event.target)) cancelRef.current(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [])

  return (
    <div
      ref={editorRef}
      className="amount-editor"
      role="group"
      aria-label={`Usual amount for ${itemName}`}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onCancel(true)
      }}
    >
      <button
        type="button"
        className="amount-editor-name"
        onClick={() => onCancel(true)}
        aria-label={`Cancel, keep the usual amount for ${itemName}`}
      >
        {itemName}
      </button>
      <div className="amount-stepper">
        <button
          type="button"
          className="amount-stepper-button"
          disabled={quantity <= 1}
          {...decrease}
          aria-label="Decrease amount"
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <span className="amount-editor-quantity" aria-live="polite" aria-atomic="true">
          {quantity}
        </span>
        <button
          ref={increaseRef}
          type="button"
          className="amount-stepper-button"
          {...increase}
          aria-label="Increase amount"
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
      {/* The closed control shows the short unit; the transparent select on top opens with full names. */}
      <span className="amount-editor-unit">
        <span aria-hidden="true">{UNIT_LABELS[unit]}</span>
        <ChevronDown size={14} aria-hidden="true" />
        <select
          className="amount-editor-unit-select"
          value={unit}
          onChange={(event) => setUnit(unitSchema.parse(event.target.value))}
          aria-label="Unit"
        >
          {UNITS.map((option) => (
            <option key={option} value={option}>
              {UNIT_NAMES[option]}
            </option>
          ))}
        </select>
      </span>
      <button
        type="button"
        className={`icon-button ${hasChanged ? 'text-success' : 'text-primary'}`}
        onClick={() => onSave({ quantity, unit })}
        aria-label={`Save amount for ${itemName}`}
      >
        <Check size={20} aria-hidden="true" />
      </button>
    </div>
  )
}

import { useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'

import { useConfirmThenClose } from '../hooks/useConfirmThenClose'
import { useOperation } from '../hooks/useOperation'
import { sortSections } from '../lib/groceries'
import { parsePrice } from '../lib/prices'
import { nameSchema } from '../schemas/models'
import type { StoreData, Section } from '../schemas/models'
import { saveCatalogItem } from '../services/groceries'
import { Modal } from './Modal'
import { SectionPicker } from './SectionPicker'

interface ItemEditorProps {
  data: StoreData
  onClose: () => void
}

export const ItemEditor = ({ data, onClose }: ItemEditorProps) => {
  const sections = sortSections(data.sections)
  const [name, setName] = useState('')
  const [pendingSectionId, setPendingSectionId] = useState<string | undefined>()
  const [price, setPrice] = useState('')
  const [nameError, setNameError] = useState('')
  const [priceError, setPriceError] = useState('')
  const { run, error: saveError, clearError } = useOperation()
  const error = nameError || saveError
  const nameInputRef = useRef<HTMLInputElement>(null)
  const priceInputRef = useRef<HTMLInputElement>(null)
  const firstSectionRef = useRef<HTMLButtonElement>(null)
  const isBusy = !!pendingSectionId
  const { isOpen, confirmedId, confirmThenClose } = useConfirmThenClose(onClose)
  const trimmedName = name.trim()
  const validateName = (): string | undefined => {
    const parsed = nameSchema.safeParse(name)
    if (parsed.success) return parsed.data
    setNameError(parsed.error.issues[0].message)
    nameInputRef.current?.focus()
    return undefined
  }
  // The price is optional; `null` means the typed price is invalid.
  const validatePrice = (): number | undefined | null => {
    const parsed = parsePrice(price)
    if (parsed.isValid) {
      setPriceError('')
      return parsed.priceCents
    }
    setPriceError(parsed.error)
    priceInputRef.current?.focus()
    return null
  }
  // With two fields the browser no longer submits on Enter, so Enter in the name moves to the price.
  const handleNameKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (!validateName()) return
    setNameError('')
    priceInputRef.current?.focus()
  }
  // Enter can't pick a section on the user's behalf, so it moves focus to the section choices.
  const handleSubmit = (event: FormEvent | KeyboardEvent<HTMLInputElement>) => {
    event.preventDefault()
    if (!validateName()) return
    setNameError('')
    if (validatePrice() === null) return
    clearError()
    firstSectionRef.current?.focus()
  }
  const handlePick = async (section: Section) => {
    const validName = validateName()
    if (!validName) return
    setNameError('')
    const priceCents = validatePrice()
    if (priceCents === null) return
    setPendingSectionId(section.id)
    const isSaved = await run(async () => {
      await saveCatalogItem(
        data.storeId,
        validName,
        section.id,
        data.catalog,
        data.revision,
        undefined,
        priceCents,
      )
    }, 'Catalog save failed')
    if (isSaved) confirmThenClose(section.id)
    else setPendingSectionId(undefined)
  }
  return (
    <Modal
      isOpen={isOpen}
      hasDisplayTitle
      title="What else sounds good?"
      onClose={() => {
        if (!isBusy) onClose()
      }}
    >
      <form onSubmit={handleSubmit} className={`space-y-5 ${isBusy ? 'is-saving' : ''}`} aria-busy={isBusy}>
        <label className="field">
          Name
          <input
            ref={nameInputRef}
            autoFocus
            required
            maxLength={100}
            autoComplete="off"
            enterKeyHint="next"
            data-1p-ignore
            value={name}
            readOnly={isBusy}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={handleNameKeyDown}
            aria-describedby={error ? 'item-error' : undefined}
          />
        </label>
        {error && (
          <p id="item-error" className="error" role="alert">
            {error}
          </p>
        )}
        <div className="field">
          <label htmlFor="item-price">
            Price <span className="field-hint">(optional, each)</span>
          </label>
          <span className="price-input">
            <span className="price-input-symbol" aria-hidden="true">
              $
            </span>
            <input
              ref={priceInputRef}
              id="item-price"
              inputMode="decimal"
              enterKeyHint="next"
              maxLength={12}
              autoComplete="off"
              placeholder="0.00"
              data-1p-ignore
              value={price}
              readOnly={isBusy}
              onChange={(event) => setPrice(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSubmit(event)
              }}
              aria-invalid={!!priceError}
              aria-describedby={priceError ? 'item-price-error' : undefined}
            />
          </span>
        </div>
        {priceError && (
          <p id="item-price-error" className="error" role="alert">
            {priceError}
          </p>
        )}
        {sections.length > 0 ? (
          <SectionPicker
            legend="Add it to"
            sections={sections}
            pendingSectionId={pendingSectionId}
            savedSectionId={confirmedId}
            savedNote="Added"
            isDisabled={isBusy}
            firstChoiceRef={firstSectionRef}
            getActionLabel={(section) =>
              trimmedName ? `Add ${trimmedName} to ${section.name}` : `Add to ${section.name}`
            }
            onPick={(section) => void handlePick(section)}
          />
        ) : (
          <p className="manage-empty">Create a section in Manage store first.</p>
        )}
      </form>
    </Modal>
  )
}

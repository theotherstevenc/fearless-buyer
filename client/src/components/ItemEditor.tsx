import { useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { useConfirmThenClose } from '../hooks/useConfirmThenClose'
import { useOperation } from '../hooks/useOperation'
import { sortSections } from '../lib/groceries'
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
  const [nameError, setNameError] = useState('')
  const { run, error: saveError, clearError } = useOperation()
  const error = nameError || saveError
  const nameInputRef = useRef<HTMLInputElement>(null)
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
  // Enter can't pick a section on the user's behalf, so it moves focus to the section choices.
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!validateName()) return
    setNameError('')
    clearError()
    firstSectionRef.current?.focus()
  }
  const handlePick = async (section: Section) => {
    const validName = validateName()
    if (!validName) return
    setNameError('')
    setPendingSectionId(section.id)
    const isSaved = await run(async () => {
      await saveCatalogItem(data.storeId, validName, section.id, data.catalog, data.revision)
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
            aria-describedby={error ? 'item-error' : undefined}
          />
        </label>
        {error && (
          <p id="item-error" className="error" role="alert">
            {error}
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

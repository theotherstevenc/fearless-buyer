import { Check, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'

import { useOperation } from '../hooks/useOperation'
import { nameSchema } from '../schemas/models'
import type { Store } from '../schemas/models'
import { createStore, deleteEmptyStore, renameStore } from '../services/stores'
import { ConfirmDialog } from './ConfirmDialog'
import { InlineNameInput } from './InlineNameInput'
import { Modal } from './Modal'
import { RenameButton } from './RenameButton'

interface StorePickerProps {
  stores: Store[]
  currentStoreId?: string
  /** Disables adding, renaming, and deleting stores (offline, connecting, or busy). Switching still works. */
  isAdminDisabled: boolean
  onSelect: (storeId: string) => void
  onClose: () => void
}

const RENAME_FORM_ID = 'store-rename-form'

/** Switches between stores, and adds, renames, or deletes them. */
export const StorePicker = ({
  stores,
  currentStoreId,
  isAdminDisabled,
  onSelect,
  onClose,
}: StorePickerProps) => {
  const { run, isBusy, error, clearError } = useOperation()
  const [newName, setNewName] = useState('')
  const [nameError, setNameError] = useState('')
  const [editingId, setEditingId] = useState<string | undefined>()
  const [deletingStore, setDeletingStore] = useState<Store | undefined>()
  const isDisabled = isAdminDisabled || isBusy

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault()
    const parsed = nameSchema.safeParse(newName)
    if (!parsed.success) {
      setNameError(parsed.error.issues[0].message)
      return
    }
    setNameError('')
    let newStoreId = ''
    const isSaved = await run(async () => {
      newStoreId = await createStore(parsed.data, stores)
    }, 'Store create failed')
    if (isSaved) {
      onSelect(newStoreId)
      onClose()
    }
  }
  const handleDelete = async () => {
    if (!deletingStore) return
    if (await run(() => deleteEmptyStore(deletingStore, stores), 'Store delete failed')) {
      setDeletingStore(undefined)
    }
  }
  const visibleError = nameError || (deletingStore ? '' : error)

  return (
    <Modal
      isOpen
      title="Stores"
      onClose={() => {
        if (!isBusy) onClose()
      }}
    >
      <div className={`space-y-5 ${isBusy ? 'is-saving' : ''}`} aria-busy={isBusy}>
        {isAdminDisabled && (
          <p className="text-sm text-muted">Adding, renaming, and deleting stores needs a connection.</p>
        )}
        <ul className="rows manage-rows" aria-label="Stores">
          {stores.map((store) => {
            const isCurrent = store.id === currentStoreId
            const isEditing = editingId === store.id
            return (
              <li key={store.id} className="manage-row">
                {isEditing ? (
                  <InlineNameInput
                    formId={RENAME_FORM_ID}
                    initialName={store.name}
                    label={`Store name for ${store.name}`}
                    onSave={(name) => run(() => renameStore(store, name), 'Store rename failed')}
                    onClose={() => setEditingId(undefined)}
                  />
                ) : (
                  <button
                    type="button"
                    className="manage-row-label flex items-center gap-2"
                    aria-current={isCurrent ? 'true' : undefined}
                    aria-label={isCurrent ? `${store.name}, current store` : `Shop at ${store.name}`}
                    onClick={() => {
                      onSelect(store.id)
                      onClose()
                    }}
                  >
                    <span className="truncate">{store.name}</span>
                    {isCurrent && <Check size={18} className="shrink-0 text-primary" aria-hidden="true" />}
                  </button>
                )}
                <div className="flex shrink-0">
                  <RenameButton
                    id={`rename-store-${store.id}`}
                    name={store.name}
                    formId={RENAME_FORM_ID}
                    isEditing={isEditing}
                    isDisabled={isDisabled}
                    onEdit={() => {
                      clearError()
                      setEditingId(store.id)
                    }}
                  />
                  <button
                    type="button"
                    className="icon-button text-danger"
                    disabled={isDisabled || isEditing}
                    aria-label={`Delete ${store.name}`}
                    onClick={() => {
                      clearError()
                      setDeletingStore(store)
                    }}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
        {visibleError && (
          <p id="store-error" className="error" role="alert">
            {visibleError}
          </p>
        )}
        <form className="flex items-end gap-2" onSubmit={(event) => void handleAdd(event)}>
          <label className="field flex-1">
            New store
            <input
              required
              maxLength={100}
              autoComplete="off"
              data-1p-ignore
              value={newName}
              readOnly={isBusy}
              onChange={(event) => setNewName(event.target.value)}
              aria-describedby={visibleError ? 'store-error' : undefined}
            />
          </label>
          <button type="submit" className="button-primary" disabled={isDisabled}>
            Add store
          </button>
        </form>
      </div>
      <ConfirmDialog
        isOpen={!!deletingStore}
        title={`Delete ${deletingStore?.name ?? 'store'}?`}
        description="Only a store with no sections can be deleted. Its grocery list is deleted too."
        cancelLabel="Keep store"
        confirmLabel="Delete store"
        busyConfirmLabel="Deleting…"
        tone="danger"
        error={error}
        isBusy={isBusy}
        isConfirmDisabled={isAdminDisabled}
        onCancel={() => {
          clearError()
          setDeletingStore(undefined)
        }}
        onConfirm={() => void handleDelete()}
      />
    </Modal>
  )
}

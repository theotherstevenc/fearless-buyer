import { ArrowDownAZ, Check, Plus, Route, Settings2, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useOperation } from '../hooks/useOperation'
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
  isManageDisabled: boolean
  /** Stores whose catalog this device sorts A–Z. */
  alphabeticalStoreIds: ReadonlySet<string>
  onToggleAlphabetical: (storeId: string) => void
  onManage: () => void
  onSelect: (storeId: string) => void
  onClose: () => void
}

const RENAME_FORM_ID = 'store-rename-form'
const UNTITLED_STORE_NAME = 'Untitled store'
const ADD_STORE_BUTTON_ID = 'add-store-button'

/** Switches between stores, and adds, renames, or deletes them. */
export const StorePicker = ({
  stores,
  currentStoreId,
  isAdminDisabled,
  isManageDisabled,
  alphabeticalStoreIds,
  onToggleAlphabetical,
  onManage,
  onSelect,
  onClose,
}: StorePickerProps) => {
  const { run, isBusy, error, clearError } = useOperation()
  const [editingId, setEditingId] = useState<string | undefined>()
  const [pendingFocusId, setPendingFocusId] = useState<string | undefined>()
  const [deletingStore, setDeletingStore] = useState<Store | undefined>()
  const editingRowRef = useRef<HTMLLIElement>(null)
  const keyboardProxyRef = useRef<HTMLInputElement>(null)
  const visibleEditingId = stores.find((store) => store.id === editingId)?.id
  const isDisabled = isAdminDisabled || isBusy
  useEffect(() => {
    if (visibleEditingId) editingRowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [visibleEditingId])
  useEffect(() => {
    if (!pendingFocusId) return
    document.getElementById(pendingFocusId)?.focus()
    setPendingFocusId(undefined)
  }, [pendingFocusId])

  const handleAdd = async () => {
    // iOS opens the keyboard only for focus inside the tap itself, and the name field appears
    // after the store is saved. Focusing this field now opens the keyboard, and it stays open
    // when the name field takes focus.
    keyboardProxyRef.current?.focus()
    let newStoreId = ''
    const isSaved = await run(async () => {
      newStoreId = await createStore(UNTITLED_STORE_NAME, stores)
    }, 'Store create failed')
    if (isSaved) {
      onSelect(newStoreId)
      setEditingId(newStoreId)
    } else {
      setPendingFocusId(ADD_STORE_BUTTON_ID)
    }
  }
  const handleDelete = async () => {
    if (!deletingStore) return
    if (await run(() => deleteEmptyStore(deletingStore, stores), 'Store delete failed')) {
      setDeletingStore(undefined)
    }
  }
  const visibleError = deletingStore ? '' : error

  return (
    <Modal
      isOpen
      title="Stores"
      isTitleHidden
      headerAction={
        <button
          id={ADD_STORE_BUTTON_ID}
          type="button"
          className="button-quiet flex items-center gap-2"
          disabled={isDisabled}
          onClick={() => void handleAdd()}
        >
          <Plus size={18} aria-hidden="true" />
          Add store
        </button>
      }
      onClose={() => {
        if (!isBusy && !editingId) onClose()
      }}
    >
      <div className={`store-picker space-y-5 ${isBusy ? 'is-saving' : ''}`} aria-busy={isBusy}>
        <input
          ref={keyboardProxyRef}
          className="keyboard-proxy"
          tabIndex={-1}
          aria-hidden="true"
          autoComplete="off"
          data-1p-ignore
        />
        {isAdminDisabled && (
          <p className="text-sm text-muted">Adding, renaming, and deleting stores needs a connection.</p>
        )}
        <ul className="rows manage-rows" aria-label="Stores">
          {stores.map((store) => {
            const isCurrent = store.id === currentStoreId
            const isEditing = editingId === store.id
            const isAlphabetical = alphabeticalStoreIds.has(store.id)
            return (
              <li key={store.id} ref={isEditing ? editingRowRef : undefined} className="manage-row">
                {isEditing ? (
                  <InlineNameInput
                    formId={RENAME_FORM_ID}
                    initialName={store.name}
                    label={`Store name for ${store.name}`}
                    onSave={(name) => run(() => renameStore(store, name), 'Store rename failed')}
                    onClose={(shouldRestoreFocus) => {
                      setEditingId(undefined)
                      if (shouldRestoreFocus) setPendingFocusId(`rename-store-${store.id}`)
                    }}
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
                  {/* A device-only preference, so it stays available offline. The icon shows the current sort. */}
                  <button
                    type="button"
                    className="icon-button icon-toggle"
                    disabled={isEditing}
                    aria-pressed={isAlphabetical}
                    aria-label={`Sort ${store.name} catalog A to Z`}
                    title={isAlphabetical ? 'Catalog sorted A–Z' : 'Catalog in store order'}
                    onClick={() => onToggleAlphabetical(store.id)}
                  >
                    {isAlphabetical ? (
                      <ArrowDownAZ size={18} aria-hidden="true" />
                    ) : (
                      <Route size={18} aria-hidden="true" />
                    )}
                  </button>
                  {isCurrent && !isEditing && (
                    <button
                      type="button"
                      className="icon-button"
                      disabled={isManageDisabled || isBusy}
                      aria-label="Manage items & layout"
                      title="Manage items & layout"
                      onClick={onManage}
                    >
                      <Settings2 size={18} aria-hidden="true" />
                    </button>
                  )}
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

import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

import { useOperation } from '../hooks/useOperation'
import { groupGroceries } from '../lib/groceries'
import type { CatalogItem, StoreData, Section } from '../schemas/models'
import {
  deleteCatalogItem,
  removeEmptySection,
  reorder,
  saveCatalogItem,
  savePrice,
  saveSection,
} from '../services/groceries'
import { ConfirmDialog } from './ConfirmDialog'
import { Modal } from './Modal'
import { MoveItemDialog } from './MoveItemDialog'
import { SectionItems } from './SectionItems'
import { SectionList } from './SectionList'
import {
  itemMoveButtonId,
  itemPriceButtonId,
  itemRenameButtonId,
  sectionRenameButtonId,
} from './storeManagerIds'

const UNTITLED_ITEM_NAME = 'Untitled item'
const UNTITLED_SECTION_NAME = 'Untitled section'
const MOVED_ITEM_HIGHLIGHT_MS = 2000

interface StoreManagerProps {
  data: StoreData
  storeName: string
  isDisabled: boolean
  onClose: () => void
  restoreFocusRef?: RefObject<HTMLElement | null>
}

export const StoreManager = ({
  data,
  storeName,
  isDisabled,
  onClose,
  restoreFocusRef,
}: StoreManagerProps) => {
  const [editingSectionId, setEditingSectionId] = useState<string | undefined>()
  const [editingItemId, setEditingItemId] = useState<string | undefined>()
  const [editingPriceItemId, setEditingPriceItemId] = useState<string | undefined>()
  const [movingItem, setMovingItem] = useState<CatalogItem | undefined>()
  const [deletingItem, setDeletingItem] = useState<CatalogItem | undefined>()
  const [deletingSection, setDeletingSection] = useState<Section | undefined>()
  const [pendingFocusId, setPendingFocusId] = useState<string | undefined>()
  const [movedItem, setMovedItem] = useState<{ id: string; sectionId: string } | undefined>()
  const [announcement, setAnnouncement] = useState('')
  const { run, isBusy, error, clearError } = useOperation()
  const groups = groupGroceries(data.sections, data.catalog, data.list, 'manage')
  const disabled = isBusy || isDisabled
  const isEditingInline = !!editingSectionId || !!editingItemId || !!editingPriceItemId
  const operate = (operation: () => Promise<void>): Promise<boolean> =>
    run(operation, 'Store management failed')
  // Inline edits unmount their input, so return keyboard focus to the control that started them.
  useEffect(() => {
    if (!pendingFocusId) return
    document.getElementById(pendingFocusId)?.focus()
    setPendingFocusId(undefined)
  }, [pendingFocusId])
  const isMovedItemPlaced = data.catalog.some(
    (item) => item.id === movedItem?.id && item.sectionId === movedItem.sectionId,
  )
  // Once the moved item renders in its new section and the move dialog has closed, bring it into
  // view and focus it so the change is easy to confirm, then let the highlight fade.
  useEffect(() => {
    if (!movedItem || !isMovedItemPlaced || movingItem) return
    // Runs after the closing dialog restores focus, so the moved item keeps it.
    const focusTimer = setTimeout(() => {
      const moveButton = document.getElementById(itemMoveButtonId(movedItem.id))
      moveButton?.closest('.manage-row')?.scrollIntoView({ block: 'nearest' })
      moveButton?.focus({ preventScroll: true })
    }, 0)
    const highlightTimer = setTimeout(() => setMovedItem(undefined), MOVED_ITEM_HIGHLIGHT_MS)
    return () => {
      clearTimeout(focusTimer)
      clearTimeout(highlightTimer)
    }
  }, [isMovedItemPlaced, movedItem, movingItem])
  // Only one inline edit is open at a time.
  const startSectionRename = (sectionId: string) => {
    clearError()
    setEditingItemId(undefined)
    setEditingPriceItemId(undefined)
    setEditingSectionId(sectionId)
  }
  const startItemRename = (itemId: string) => {
    clearError()
    setEditingSectionId(undefined)
    setEditingPriceItemId(undefined)
    setEditingItemId(itemId)
  }
  const startPriceEdit = (itemId: string) => {
    clearError()
    setEditingSectionId(undefined)
    setEditingItemId(undefined)
    setEditingPriceItemId(itemId)
  }
  const handleSectionAdd = async () => {
    let newSectionId = ''
    const isSaved = await operate(async () => {
      newSectionId = await saveSection(data.storeId, UNTITLED_SECTION_NAME, data.sections, data.revision)
    })
    if (isSaved) startSectionRename(newSectionId)
  }
  const handleItemAdd = async (section: Section) => {
    let newItemId = ''
    const isSaved = await operate(async () => {
      newItemId = await saveCatalogItem(
        data.storeId,
        UNTITLED_ITEM_NAME,
        section.id,
        data.catalog,
        data.revision,
      )
    })
    if (isSaved) startItemRename(newItemId)
  }
  const handleSectionDelete = async () => {
    if (!deletingSection) return
    if (await operate(() => removeEmptySection(data.storeId, deletingSection, data.revision))) {
      if (editingSectionId === deletingSection.id) setEditingSectionId(undefined)
      setDeletingSection(undefined)
    }
  }
  const handleItemDelete = async () => {
    if (!deletingItem) return
    if (await operate(() => deleteCatalogItem(data.storeId, deletingItem.id, data.revision)))
      setDeletingItem(undefined)
  }
  return (
    <Modal
      isOpen
      hasDisplayTitle
      hasInsetScrollArea
      title={`${storeName}, your route`}
      restoreFocusRef={restoreFocusRef}
      onClose={() => {
        // Escape cancels an inline edit instead of closing the whole dialog.
        if (!isBusy && !isEditingInline) onClose()
      }}
    >
      <p className="sr-only" role="status">
        {announcement}
      </p>
      <div className={`space-y-5 ${isBusy ? 'is-saving' : ''}`} aria-busy={isBusy}>
        {error && !deletingItem && !deletingSection && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <SectionList
          sections={groups.map(({ section }) => section)}
          editingSectionId={editingSectionId}
          isDisabled={disabled}
          onAdd={() => void handleSectionAdd()}
          onStartRename={(section) => startSectionRename(section.id)}
          onRename={(section, name) =>
            operate(async () => {
              await saveSection(data.storeId, name, data.sections, data.revision, section)
            })
          }
          onFinishRename={(section, shouldRestoreFocus) => {
            setEditingSectionId(undefined)
            if (shouldRestoreFocus) setPendingFocusId(sectionRenameButtonId(section.id))
          }}
          onDelete={(section) => {
            clearError()
            setDeletingSection(section)
          }}
          onReorder={(ids) => operate(() => reorder(data.storeId, 'sections', ids, data.revision))}
        />
        {groups.map(({ section, items }) => (
          <SectionItems
            key={section.id}
            section={section}
            items={items}
            editingItemId={editingItemId}
            editingPriceItemId={editingPriceItemId}
            highlightedItemId={isMovedItemPlaced ? movedItem?.id : undefined}
            isDisabled={disabled}
            onAdd={() => void handleItemAdd(section)}
            onStartRename={(item) => startItemRename(item.id)}
            onRename={(item, name) =>
              operate(async () => {
                await saveCatalogItem(data.storeId, name, item.sectionId, data.catalog, data.revision, item)
              })
            }
            onFinishRename={(item, shouldRestoreFocus) => {
              setEditingItemId(undefined)
              if (shouldRestoreFocus) setPendingFocusId(itemRenameButtonId(item.id))
            }}
            onStartPriceEdit={(item) => startPriceEdit(item.id)}
            onSavePrice={(item, priceCents) => operate(() => savePrice(data.storeId, item.id, priceCents))}
            onFinishPriceEdit={(item, shouldRestoreFocus) => {
              setEditingPriceItemId(undefined)
              if (shouldRestoreFocus) setPendingFocusId(itemPriceButtonId(item.id))
            }}
            onMove={setMovingItem}
            onDelete={(item) => {
              clearError()
              setDeletingItem(item)
            }}
            onReorder={(ids) => operate(() => reorder(data.storeId, 'catalog', ids, data.revision))}
          />
        ))}
      </div>
      {movingItem && (
        <MoveItemDialog
          data={data}
          item={movingItem}
          onMoved={(section) => {
            setMovedItem({ id: movingItem.id, sectionId: section.id })
            setAnnouncement(`Moved ${movingItem.name} to ${section.name}.`)
          }}
          onClose={() => setMovingItem(undefined)}
        />
      )}
      <ConfirmDialog
        isOpen={!!deletingSection}
        title={`Delete ${deletingSection?.name ?? 'section'}?`}
        description="This removes the empty section from your store for both of you."
        cancelLabel="Keep section"
        confirmLabel="Delete section"
        tone="danger"
        error={error}
        isBusy={isBusy}
        isConfirmDisabled={isDisabled}
        onCancel={() => setDeletingSection(undefined)}
        onConfirm={() => void handleSectionDelete()}
      />
      <ConfirmDialog
        isOpen={!!deletingItem}
        title={`Delete ${deletingItem?.name ?? 'item'}?`}
        description="This permanently removes the item from your catalog and the current list for both of you."
        cancelLabel="Keep item"
        confirmLabel="Delete item"
        tone="danger"
        error={error}
        isBusy={isBusy}
        isConfirmDisabled={isDisabled}
        onCancel={() => setDeletingItem(undefined)}
        onConfirm={() => void handleItemDelete()}
      />
    </Modal>
  )
}

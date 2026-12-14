import { DollarSign, FolderInput, Trash2 } from 'lucide-react'

import { getAmount } from '../lib/amounts'
import { describeUnitPrice, PRICE_UNIT_NAMES } from '../lib/prices'
import type { CatalogItem, Section } from '../schemas/models'
import { InlineEditButton } from './InlineEditButton'
import { InlineNameInput } from './InlineNameInput'
import { InlinePriceInput } from './InlinePriceInput'
import { ManageHeading } from './ManageHeading'
import { RenameButton } from './RenameButton'
import { SortableRows } from './SortableRows'
import {
  itemMoveButtonId,
  itemPriceButtonId,
  itemPriceFormId,
  itemRenameButtonId,
  itemRenameFormId,
} from './storeManagerIds'

interface SectionItemsProps {
  section: Section
  items: CatalogItem[]
  editingItemId: string | undefined
  editingPriceItemId: string | undefined
  highlightedItemId: string | undefined
  isDisabled: boolean
  onAdd: () => void
  onStartRename: (item: CatalogItem) => void
  onRename: (item: CatalogItem, name: string) => Promise<boolean>
  onFinishRename: (item: CatalogItem, shouldRestoreFocus: boolean) => void
  onStartPriceEdit: (item: CatalogItem) => void
  onSavePrice: (item: CatalogItem, priceCents: number | undefined) => Promise<boolean>
  onFinishPriceEdit: (item: CatalogItem, shouldRestoreFocus: boolean) => void
  onMove: (item: CatalogItem) => void
  onDelete: (item: CatalogItem) => void
  onReorder: (ids: string[]) => Promise<boolean>
}

const getPriceEditLabel = (item: CatalogItem): string => {
  if (item.priceCents === undefined) return `Set price for ${item.name}`
  return `Edit price for ${item.name}, now ${describeUnitPrice(item.priceCents, getAmount(item).unit)}`
}

const renderEditor = (
  item: CatalogItem,
  {
    editingItemId,
    editingPriceItemId,
    onRename,
    onFinishRename,
    onSavePrice,
    onFinishPriceEdit,
  }: SectionItemsProps,
) => {
  if (editingItemId === item.id)
    return (
      <InlineNameInput
        formId={itemRenameFormId(item.id)}
        initialName={item.name}
        label={`Rename ${item.name}`}
        onSave={(name) => onRename(item, name)}
        onClose={(shouldRestoreFocus) => onFinishRename(item, shouldRestoreFocus)}
      />
    )
  if (editingPriceItemId === item.id)
    return (
      <InlinePriceInput
        formId={itemPriceFormId(item.id)}
        itemName={item.name}
        priceCents={item.priceCents}
        unitLabel={PRICE_UNIT_NAMES[getAmount(item).unit]}
        onSave={(priceCents) => onSavePrice(item, priceCents)}
        onClose={(shouldRestoreFocus) => onFinishPriceEdit(item, shouldRestoreFocus)}
      />
    )
  return undefined
}

/** One section's card: its items in order, with rename, price, move, delete, and reorder controls. */
export const SectionItems = (props: SectionItemsProps) => {
  const {
    section,
    items,
    editingItemId,
    editingPriceItemId,
    highlightedItemId,
    isDisabled,
    onAdd,
    onStartRename,
    onStartPriceEdit,
    onMove,
    onDelete,
    onReorder,
  } = props
  return (
    <section className="manage-section" aria-label={`${section.name} items`}>
      <ManageHeading
        title={section.name}
        actionLabel="Add item"
        actionAccessibleLabel={`Add item to ${section.name}`}
        isDisabled={isDisabled}
        onAction={onAdd}
      />
      {items.length > 0 ? (
        <SortableRows
          isBusy={isDisabled}
          rows={items.map((item) => ({
            id: item.id,
            isHighlighted: highlightedItemId === item.id,
            label: item.name,
            editor: renderEditor(item, props),
            actions: (
              <>
                <RenameButton
                  id={itemRenameButtonId(item.id)}
                  name={item.name}
                  formId={itemRenameFormId(item.id)}
                  isEditing={editingItemId === item.id}
                  isDisabled={isDisabled}
                  onEdit={() => onStartRename(item)}
                />
                <InlineEditButton
                  id={itemPriceButtonId(item.id)}
                  formId={itemPriceFormId(item.id)}
                  isEditing={editingPriceItemId === item.id}
                  isDisabled={isDisabled}
                  // The badge marks an item that already has a price; the label says so for screen readers.
                  icon={
                    item.priceCents === undefined ? (
                      <DollarSign size={16} />
                    ) : (
                      <span className="price-badge">
                        <DollarSign size={16} strokeWidth={2.5} />
                      </span>
                    )
                  }
                  editLabel={getPriceEditLabel(item)}
                  saveLabel={`Save price for ${item.name}`}
                  onEdit={() => onStartPriceEdit(item)}
                />
                <button
                  id={itemMoveButtonId(item.id)}
                  className="icon-button"
                  disabled={isDisabled}
                  aria-label={`Move ${item.name} to another section`}
                  onClick={() => onMove(item)}
                >
                  <FolderInput size={16} />
                </button>
                <button
                  className="icon-button text-danger"
                  disabled={isDisabled}
                  aria-label={`Delete ${item.name} from catalog`}
                  onClick={() => onDelete(item)}
                >
                  <Trash2 size={16} />
                </button>
              </>
            ),
          }))}
          onReorder={onReorder}
        />
      ) : (
        <p className="manage-empty">No items here yet.</p>
      )}
    </section>
  )
}

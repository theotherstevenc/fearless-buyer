import { FolderInput, Trash2 } from 'lucide-react'

import type { CatalogItem, Section } from '../schemas/models'
import { InlineNameInput } from './InlineNameInput'
import { ManageHeading } from './ManageHeading'
import { RenameButton } from './RenameButton'
import { SortableRows } from './SortableRows'
import { itemMoveButtonId, itemRenameButtonId, itemRenameFormId } from './storeManagerIds'

interface SectionItemsProps {
  section: Section
  items: CatalogItem[]
  editingItemId: string | undefined
  highlightedItemId: string | undefined
  isDisabled: boolean
  onAdd: () => void
  onStartRename: (item: CatalogItem) => void
  onRename: (item: CatalogItem, name: string) => Promise<boolean>
  onFinishRename: (item: CatalogItem, shouldRestoreFocus: boolean) => void
  onMove: (item: CatalogItem) => void
  onDelete: (item: CatalogItem) => void
  onReorder: (ids: string[]) => Promise<boolean>
}

/** One section's card: its items in order, with rename, move, delete, and reorder controls. */
export const SectionItems = ({
  section,
  items,
  editingItemId,
  highlightedItemId,
  isDisabled,
  onAdd,
  onStartRename,
  onRename,
  onFinishRename,
  onMove,
  onDelete,
  onReorder,
}: SectionItemsProps) => (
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
          editor:
            editingItemId === item.id ? (
              <InlineNameInput
                formId={itemRenameFormId(item.id)}
                initialName={item.name}
                label={`Rename ${item.name}`}
                onSave={(name) => onRename(item, name)}
                onClose={(shouldRestoreFocus) => onFinishRename(item, shouldRestoreFocus)}
              />
            ) : undefined,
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

import { Trash2 } from 'lucide-react'

import type { Section } from '../schemas/models'
import { InlineNameInput } from './InlineNameInput'
import { ManageHeading } from './ManageHeading'
import { RenameButton } from './RenameButton'
import { SortableRows } from './SortableRows'
import { sectionRenameButtonId, sectionRenameFormId } from './storeManagerIds'

interface SectionListProps {
  sections: Section[]
  editingSectionId: string | undefined
  isDisabled: boolean
  onAdd: () => void
  onStartRename: (section: Section) => void
  onRename: (section: Section, name: string) => Promise<boolean>
  onFinishRename: (section: Section, shouldRestoreFocus: boolean) => void
  onDelete: (section: Section) => void
  onReorder: (ids: string[]) => Promise<boolean>
}

/** The store's sections in route order, with rename, delete, and reorder controls. */
export const SectionList = ({
  sections,
  editingSectionId,
  isDisabled,
  onAdd,
  onStartRename,
  onRename,
  onFinishRename,
  onDelete,
  onReorder,
}: SectionListProps) => (
  <section className="manage-section" aria-label="Store sections">
    <ManageHeading
      title="Sections"
      actionLabel="Add section"
      actionAccessibleLabel="Add section"
      isDisabled={isDisabled}
      onAction={onAdd}
    />
    {sections.length === 0 ? (
      <p className="manage-empty">Add your first section to start organizing your items.</p>
    ) : (
      <SortableRows
        isBusy={isDisabled}
        rows={sections.map((section) => ({
          id: section.id,
          label: section.name,
          editor:
            editingSectionId === section.id ? (
              <InlineNameInput
                formId={sectionRenameFormId(section.id)}
                initialName={section.name}
                label={`Rename section ${section.name}`}
                onSave={(name) => onRename(section, name)}
                onClose={(shouldRestoreFocus) => onFinishRename(section, shouldRestoreFocus)}
              />
            ) : undefined,
          actions: (
            <>
              <RenameButton
                id={sectionRenameButtonId(section.id)}
                name={section.name}
                formId={sectionRenameFormId(section.id)}
                isEditing={editingSectionId === section.id}
                isDisabled={isDisabled}
                onEdit={() => onStartRename(section)}
              />
              <button
                className={`icon-button ${section.itemCount > 0 ? 'is-unavailable' : ''}`}
                disabled={isDisabled || section.itemCount > 0}
                title={section.itemCount ? 'Move items out before removing this section' : undefined}
                aria-label={`Remove empty section ${section.name}`}
                onClick={() => onDelete(section)}
              >
                <Trash2 size={16} />
              </button>
            </>
          ),
        }))}
        onReorder={onReorder}
      />
    )}
  </section>
)

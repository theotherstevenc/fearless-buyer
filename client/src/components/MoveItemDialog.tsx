import { useState } from 'react'

import { useConfirmThenClose } from '../hooks/useConfirmThenClose'
import { useOperation } from '../hooks/useOperation'
import { sortSections } from '../lib/groceries'
import type { CatalogItem, StoreData, Section } from '../schemas/models'
import { saveCatalogItem } from '../services/groceries'
import { Modal } from './Modal'
import { SectionPicker } from './SectionPicker'

interface MoveItemDialogProps {
  data: StoreData
  item: CatalogItem
  onMoved: (section: Section) => void
  onClose: () => void
}

export const MoveItemDialog = ({ data, item, onMoved, onClose }: MoveItemDialogProps) => {
  const sections = sortSections(data.sections)
  const [pendingSectionId, setPendingSectionId] = useState<string | undefined>()
  const { run, error } = useOperation()
  const isBusy = !!pendingSectionId
  const { isOpen, confirmedId, confirmThenClose } = useConfirmThenClose(onClose)
  const handlePick = async (section: Section) => {
    setPendingSectionId(section.id)
    const isMoved = await run(async () => {
      await saveCatalogItem(data.storeId, item.name, section.id, data.catalog, data.revision, item)
    }, 'Moving item failed')
    if (!isMoved) {
      setPendingSectionId(undefined)
      return
    }
    onMoved(section)
    confirmThenClose(section.id)
  }
  return (
    <Modal
      isOpen={isOpen}
      title={`Move ${item.name}`}
      onClose={() => {
        if (!isBusy) onClose()
      }}
    >
      <div className={`space-y-5 ${isBusy ? 'is-saving' : ''}`} aria-busy={isBusy}>
        {error && (
          <p id="move-item-error" className="error" role="alert">
            {error}
          </p>
        )}
        <SectionPicker
          legend="Store section"
          isLegendHidden
          sections={sections}
          currentSectionId={item.sectionId}
          pendingSectionId={pendingSectionId}
          savedSectionId={confirmedId}
          savedNote="Moved"
          isDisabled={isBusy}
          isFirstChoiceAutoFocused
          describedBy={error ? 'move-item-error' : undefined}
          getActionLabel={(section) => `Move ${item.name} to ${section.name}`}
          onPick={(section) => void handlePick(section)}
        />
      </div>
    </Modal>
  )
}

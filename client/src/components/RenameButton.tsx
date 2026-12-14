import { Pencil } from 'lucide-react'

import { InlineEditButton } from './InlineEditButton'

interface RenameButtonProps {
  id: string
  name: string
  formId: string
  isEditing: boolean
  isDisabled: boolean
  onEdit: () => void
}

export const RenameButton = ({ id, name, formId, isEditing, isDisabled, onEdit }: RenameButtonProps) => (
  <InlineEditButton
    id={id}
    formId={formId}
    isEditing={isEditing}
    isDisabled={isDisabled}
    icon={<Pencil size={16} />}
    editLabel={`Rename ${name}`}
    saveLabel={`Save ${name}`}
    onEdit={onEdit}
  />
)

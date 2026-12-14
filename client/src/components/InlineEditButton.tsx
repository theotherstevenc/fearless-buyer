import { Check } from 'lucide-react'
import type { ReactNode } from 'react'

interface InlineEditButtonProps {
  id: string
  formId: string
  isEditing: boolean
  isDisabled: boolean
  icon: ReactNode
  editLabel: string
  saveLabel: string
  onEdit: () => void
}

// While editing, this becomes the submit button for the inline form. Preventing mousedown keeps
// focus in the field, so the click saves once instead of a blur save closing the edit first.
// Distinct keys render separate elements: if React reused the clicked edit button as the submit
// button, the browser would submit the form for that same click and close the edit immediately.
export const InlineEditButton = ({
  id,
  formId,
  isEditing,
  isDisabled,
  icon,
  editLabel,
  saveLabel,
  onEdit,
}: InlineEditButtonProps) =>
  isEditing ? (
    <button
      key="save"
      id={id}
      type="submit"
      form={formId}
      className="icon-button text-success"
      disabled={isDisabled}
      aria-label={saveLabel}
      onMouseDown={(event) => event.preventDefault()}
    >
      <Check size={18} />
    </button>
  ) : (
    <button
      key="edit"
      id={id}
      type="button"
      className="icon-button"
      disabled={isDisabled}
      aria-label={editLabel}
      onClick={onEdit}
    >
      {icon}
    </button>
  )

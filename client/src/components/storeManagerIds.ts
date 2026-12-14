// Element IDs shared by the store manager's rows, so focus can return to the control that
// started an inline edit and land on an item after it moves.
export const sectionRenameButtonId = (sectionId: string): string => `manage-section-rename-${sectionId}`
export const sectionRenameFormId = (sectionId: string): string => `manage-section-rename-form-${sectionId}`
export const itemRenameButtonId = (itemId: string): string => `manage-item-rename-${itemId}`
export const itemRenameFormId = (itemId: string): string => `manage-item-rename-form-${itemId}`
export const itemMoveButtonId = (itemId: string): string => `manage-item-move-${itemId}`
export const itemPriceButtonId = (itemId: string): string => `manage-item-price-${itemId}`
export const itemPriceFormId = (itemId: string): string => `manage-item-price-form-${itemId}`

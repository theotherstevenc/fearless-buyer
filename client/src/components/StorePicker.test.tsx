import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Store } from '../schemas/models'
import { createStore, deleteEmptyStore, renameStore } from '../services/stores'
import { StorePicker } from './StorePicker'

vi.mock('../services/stores', () => ({
  createStore: vi.fn(),
  deleteEmptyStore: vi.fn(),
  renameStore: vi.fn(),
}))

const stores: Store[] = [
  { id: 'trader-joes', name: "Trader Joe's", sortOrder: 0, sectionCount: 12 },
  { id: 'target', name: 'Target', sortOrder: 1, sectionCount: 0 },
]
const scrollIntoView = vi.fn()

beforeEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView.mockClear()
  vi.mocked(createStore).mockReset().mockResolvedValue('costco')
  vi.mocked(deleteEmptyStore).mockReset().mockResolvedValue(undefined)
  vi.mocked(renameStore).mockReset().mockResolvedValue(undefined)
})

const renderPicker = (isAdminDisabled = false) => {
  const onSelect = vi.fn()
  const onClose = vi.fn()
  const onManage = vi.fn()
  const onToggleAlphabetical = vi.fn()
  const props = {
    stores,
    currentStoreId: 'trader-joes',
    isAdminDisabled,
    isManageDisabled: isAdminDisabled,
    alphabeticalStoreIds: new Set(['target']),
    onToggleAlphabetical,
    onManage,
    onSelect,
    onClose,
  }
  const { rerender } = render(<StorePicker {...props} />)
  return {
    onSelect,
    onClose,
    onManage,
    onToggleAlphabetical,
    rerenderStores: (nextStores: Store[]) => rerender(<StorePicker {...props} stores={nextStores} />),
  }
}

describe('StorePicker', () => {
  it('shows and toggles each store’s A–Z catalog sort, even offline', async () => {
    const user = userEvent.setup()
    const { onToggleAlphabetical, onClose } = renderPicker(true)
    const traderJoes = screen.getByRole('button', { name: "Sort Trader Joe's catalog A to Z" })
    expect(traderJoes).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Sort Target catalog A to Z' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(traderJoes)

    expect(onToggleAlphabetical).toHaveBeenCalledExactlyOnceWith('trader-joes')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('marks the current store and switches to another', async () => {
    const user = userEvent.setup()
    const { onSelect, onClose } = renderPicker()
    expect(screen.getByRole('button', { name: "Trader Joe's, current store" })).toHaveAttribute(
      'aria-current',
      'true',
    )

    await user.click(screen.getByRole('button', { name: 'Shop at Target' }))

    expect(onSelect).toHaveBeenCalledExactlyOnceWith('target')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('keeps management with the current store without repeating its name', async () => {
    const user = userEvent.setup()
    const { onManage } = renderPicker()
    const row = screen.getByRole('button', { name: "Trader Joe's, current store" }).closest('li')
    expect(row).not.toBeNull()
    expect(screen.getAllByText("Trader Joe's")).toHaveLength(1)
    if (!row) throw new Error('Current store row is missing')
    await user.click(within(row).getByRole('button', { name: 'Manage items & layout' }))
    expect(onManage).toHaveBeenCalledOnce()
  })

  it('creates an untitled store and edits it once the live store list arrives', async () => {
    const user = userEvent.setup()
    const { onSelect, onClose, rerenderStores } = renderPicker()
    let finishCreate = (_id: string) => {}
    vi.mocked(createStore).mockReturnValueOnce(new Promise((resolve) => (finishCreate = resolve)))
    await user.click(screen.getByRole('button', { name: 'Add store' }))
    // iOS only opens the keyboard for a field focused during the tap.
    expect(document.activeElement).toBeInstanceOf(HTMLInputElement)
    await act(async () => finishCreate('costco'))

    expect(createStore).toHaveBeenCalledExactlyOnceWith('Untitled store', stores)
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('costco')
    expect(onClose).not.toHaveBeenCalled()
    const newStore: Store = { id: 'costco', name: 'Untitled store', sortOrder: 2, sectionCount: 0 }
    rerenderStores([...stores, newStore])
    const input = screen.getByRole('textbox', { name: 'Store name for Untitled store' })
    expect(input).toHaveFocus()
    expect(input).toHaveValue('Untitled store')
    expect(input).toHaveProperty('selectionStart', 0)
    expect(input).toHaveProperty('selectionEnd', 'Untitled store'.length)
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' })

    await user.keyboard('Costco{Enter}')
    expect(renameStore).toHaveBeenCalledExactlyOnceWith(newStore, 'Costco')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Rename Untitled store' })).toHaveFocus()
  })

  it('keeps the picker open and reports a failed store creation', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(createStore).mockRejectedValueOnce(new Error('Could not create store. Please try again.'))
    const user = userEvent.setup()
    const { onSelect, onClose } = renderPicker()
    await user.click(screen.getByRole('button', { name: 'Add store' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Could not create store. Please try again.')
    expect(onSelect).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Add store' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Add store' })).toHaveFocus()
    log.mockRestore()
  })

  it('cancels editing with Escape without closing the picker or saving a rename', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPicker()
    await user.click(screen.getByRole('button', { name: 'Rename Target' }))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rename Target' })).toHaveFocus()
    expect(renameStore).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('renames a store inline', async () => {
    const user = userEvent.setup()
    renderPicker()
    await user.click(screen.getByRole('button', { name: 'Rename Target' }))
    const input = screen.getByRole('textbox', { name: 'Store name for Target' })
    await user.clear(input)
    await user.type(input, 'Target Downtown{Enter}')

    expect(renameStore).toHaveBeenCalledExactlyOnceWith(stores[1], 'Target Downtown')
  })

  it('deletes a store only after confirmation and shows why a delete failed', async () => {
    const user = userEvent.setup()
    renderPicker()
    await user.click(screen.getByRole('button', { name: 'Delete Target' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Target?' })
    expect(deleteEmptyStore).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Delete store' }))
    expect(deleteEmptyStore).toHaveBeenCalledExactlyOnceWith(stores[1], stores)
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Delete Target?' })).not.toBeInTheDocument(),
    )

    vi.mocked(deleteEmptyStore).mockRejectedValueOnce(
      new Error("Remove this store's sections in the store manager before deleting it."),
    )
    await user.click(screen.getByRole('button', { name: "Delete Trader Joe's" }))
    await user.click(screen.getByRole('button', { name: 'Delete store' }))
    expect(
      within(screen.getByRole('dialog', { name: "Delete Trader Joe's?" })).getByRole('alert'),
    ).toHaveTextContent("Remove this store's sections")
  })

  it('still switches stores while store changes are unavailable', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderPicker(true)
    expect(screen.getByRole('button', { name: 'Add store' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Rename Target' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Delete Target' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Manage items & layout' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Shop at Target' }))
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('target')
  })
})

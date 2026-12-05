import { render, screen, waitFor, within } from '@testing-library/react'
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

beforeEach(() => {
  vi.mocked(createStore).mockReset().mockResolvedValue('costco')
  vi.mocked(deleteEmptyStore).mockReset().mockResolvedValue(undefined)
  vi.mocked(renameStore).mockReset().mockResolvedValue(undefined)
})

const renderPicker = (isAdminDisabled = false) => {
  const onSelect = vi.fn()
  const onClose = vi.fn()
  render(
    <StorePicker
      stores={stores}
      currentStoreId="trader-joes"
      isAdminDisabled={isAdminDisabled}
      onSelect={onSelect}
      onClose={onClose}
    />,
  )
  return { onSelect, onClose }
}

describe('StorePicker', () => {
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

  it('adds a store and switches to it', async () => {
    const user = userEvent.setup()
    const { onSelect, onClose } = renderPicker()
    await user.type(screen.getByRole('textbox', { name: 'New store' }), '  Costco ')
    await user.click(screen.getByRole('button', { name: 'Add store' }))

    expect(createStore).toHaveBeenCalledExactlyOnceWith('Costco', stores)
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('costco')
    expect(onClose).toHaveBeenCalledOnce()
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

    await user.click(screen.getByRole('button', { name: 'Shop at Target' }))
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('target')
  })
})

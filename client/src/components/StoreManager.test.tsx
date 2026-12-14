import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  deleteCatalogItem,
  removeEmptySection,
  saveCatalogItem,
  savePrice,
  saveSection,
} from '../services/groceries'
import { fixtureData } from '../test/fixtures'
import { StoreManager } from './StoreManager'

vi.mock('../services/groceries', () => ({
  deleteCatalogItem: vi.fn(),
  removeEmptySection: vi.fn(),
  reorder: vi.fn(),
  saveCatalogItem: vi.fn(),
  savePrice: vi.fn(),
  saveSection: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(deleteCatalogItem).mockReset().mockResolvedValue(undefined)
  vi.mocked(removeEmptySection).mockReset().mockResolvedValue(undefined)
  vi.mocked(saveCatalogItem).mockReset().mockResolvedValue('new-item')
  vi.mocked(savePrice).mockReset().mockResolvedValue(undefined)
  vi.mocked(saveSection).mockReset().mockResolvedValue('new-section')
})

describe('StoreManager', () => {
  it('shows an empty section without an empty reorder list', () => {
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />)
    const section = screen.getByRole('region', { name: 'Bakery items' })

    expect(within(section).getByText('No items here yet.')).toBeInTheDocument()
    expect(within(section).queryByRole('list')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove empty section Bakery' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Remove empty section Produce' })).toBeDisabled()
  })

  it('requires confirmation before deleting an empty section and respects cancel', async () => {
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Remove empty section Bakery' }))
    expect(removeEmptySection).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Keep section' }))
    expect(removeEmptySection).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Remove empty section Bakery' }))
    await user.click(screen.getByRole('button', { name: 'Delete section' }))

    expect(removeEmptySection).toHaveBeenCalledExactlyOnceWith('trader-joes', fixtureData.sections[2], 0)
    expect(screen.queryByRole('dialog', { name: 'Delete Bakery?' })).not.toBeInTheDocument()
  })

  it('keeps section deletion open with an error if the section changed', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(removeEmptySection).mockRejectedValueOnce(new Error('Section changed. Please try again.'))
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Remove empty section Bakery' }))
    await user.click(screen.getByRole('button', { name: 'Delete section' }))

    const dialog = screen.getByRole('dialog', { name: 'Delete Bakery?' })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Section changed. Please try again.')
    expect(within(dialog).getByRole('button', { name: 'Delete section' })).toBeEnabled()
    await user.click(within(dialog).getByRole('button', { name: 'Delete section' }))
    expect(screen.queryByRole('dialog', { name: 'Delete Bakery?' })).not.toBeInTheDocument()
    log.mockRestore()
  })

  it('requires confirmation before deleting an item, including one already on the list', async () => {
    const data = {
      ...fixtureData,
      list: { items: { lemons: { quantity: 1, completed: true } } },
    }
    render(<StoreManager storeName="Trader Joe's" data={data} isDisabled={false} onClose={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Delete Lemons from catalog' }))
    expect(deleteCatalogItem).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Keep item' }))
    expect(deleteCatalogItem).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Delete Lemons from catalog' }))
    await user.click(screen.getByRole('button', { name: 'Delete item' }))

    expect(deleteCatalogItem).toHaveBeenCalledExactlyOnceWith('trader-joes', 'lemons', 0)
    expect(screen.queryByRole('dialog', { name: 'Delete Lemons?' })).not.toBeInTheDocument()
  })

  it('keeps the confirmation open with a retryable error when deletion fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(deleteCatalogItem).mockRejectedValueOnce(new Error('Catalog changed. Please try again.'))
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Delete Lemons from catalog' }))
    await user.click(screen.getByRole('button', { name: 'Delete item' }))

    const dialog = screen.getByRole('dialog', { name: 'Delete Lemons?' })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Catalog changed. Please try again.')
    expect(within(dialog).getByRole('button', { name: 'Delete item' })).toBeEnabled()
    await user.click(within(dialog).getByRole('button', { name: 'Delete item' }))
    expect(screen.queryByRole('dialog', { name: 'Delete Lemons?' })).not.toBeInTheDocument()
    log.mockRestore()
  })

  it('opens the move dialog for an item and returns to management when Escape dismisses it', async () => {
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Move Lemons to another section' }))
    expect(screen.getByRole('dialog', { name: 'Move Lemons' })).toBeInTheDocument()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: 'Move Lemons' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: "Trader Joe's, your route" })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Move Lemons to another section' })).toHaveFocus(),
    )
  })

  it('focuses, highlights, and announces an item once it appears in its new section', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const { rerender } = render(
      <StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Move Lemons to another section' }))

    await user.click(screen.getByRole('button', { name: 'Move Lemons to Bakery' }))
    const movedData = {
      ...fixtureData,
      catalog: fixtureData.catalog.map((item) =>
        item.id === 'lemons' ? { ...item, sectionId: 'bakery' } : item,
      ),
    }
    rerender(<StoreManager storeName="Trader Joe's" data={movedData} isDisabled={false} onClose={vi.fn()} />)

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Move Lemons' })).not.toBeInTheDocument())
    const bakery = screen.getByRole('region', { name: 'Bakery items' })
    const moveButton = within(bakery).getByRole('button', { name: 'Move Lemons to another section' })
    await waitFor(() => expect(moveButton).toHaveFocus())
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
    expect(moveButton.closest('li')).toHaveClass('is-highlighted')
    expect(screen.getByText('Moved Lemons to Bakery.')).toHaveAttribute('role', 'status')
  })

  it('renames a section in place in the section list and returns focus to its rename button', async () => {
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Rename Produce' }))
    const input = screen.getByRole('textbox', { name: 'Rename section Produce' })
    expect(input).toHaveFocus()

    await user.clear(input)
    await user.type(input, 'Fresh finds{Enter}')

    expect(saveSection).toHaveBeenCalledExactlyOnceWith(
      'trader-joes',
      'Fresh finds',
      fixtureData.sections,
      0,
      fixtureData.sections[1],
    )
    expect(screen.queryByRole('textbox', { name: 'Rename section Produce' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rename Produce' })).toHaveFocus())
  })

  it('edits an item price in place, saving with the check button, then returns focus', async () => {
    const catalog = fixtureData.catalog.map((item) =>
      item.id === 'peas' ? { ...item, priceCents: 299, quantity: 1, unit: 'lb' as const } : item,
    )
    render(
      <StoreManager
        storeName="Trader Joe's"
        data={{ ...fixtureData, catalog }}
        isDisabled={false}
        onClose={vi.fn()}
      />,
    )
    const user = userEvent.setup()
    const priceButton = screen.getByRole('button', { name: 'Edit price for Peas, now $2.99 per pound' })
    expect(screen.queryByText(/\$2\.99/)).not.toBeInTheDocument()
    expect(priceButton.querySelector('.price-badge')).toBeInTheDocument()
    const unpricedButton = screen.getByRole('button', { name: 'Set price for Apples' })
    expect(unpricedButton.querySelector('.price-badge')).not.toBeInTheDocument()

    await user.click(priceButton)
    const input = screen.getByRole('textbox', { name: 'Price for Peas, per pound' })
    expect(input).toHaveValue('2.99')
    await user.clear(input)
    await user.type(input, '3.49')
    await user.click(screen.getByRole('button', { name: 'Save price for Peas' }))

    expect(savePrice).toHaveBeenCalledExactlyOnceWith('trader-joes', 'peas', 349)
    expect(screen.queryByRole('textbox', { name: /Price for Peas/ })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: /Edit price for Peas/ })).toHaveFocus())
  })

  it('clears a price when left blank, and keeps the editor open on an invalid price', async () => {
    const catalog = fixtureData.catalog.map((item) =>
      item.id === 'lemons' ? { ...item, priceCents: 79 } : item,
    )
    render(
      <StoreManager
        storeName="Trader Joe's"
        data={{ ...fixtureData, catalog }}
        isDisabled={false}
        onClose={vi.fn()}
      />,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Set price for Apples' }))
    await user.type(screen.getByRole('textbox', { name: 'Price for Apples, each' }), 'cheap{Enter}')

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a price like 3.99.')
    expect(screen.getByRole('textbox', { name: 'Price for Apples, each' })).toHaveFocus()
    expect(savePrice).not.toHaveBeenCalled()

    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Edit price for Lemons, now $0.79' }))
    await user.clear(screen.getByRole('textbox', { name: 'Price for Lemons, each' }))
    await user.keyboard('{Enter}')

    expect(savePrice).toHaveBeenCalledExactlyOnceWith('trader-joes', 'lemons', undefined)
  })

  it('cancels an inline rename with Escape without saving or closing the dialog', async () => {
    const onClose = vi.fn()
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={onClose} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Rename Produce' }))
    await user.type(screen.getByRole('textbox', { name: 'Rename section Produce' }), 'Fresh finds')

    await user.keyboard('{Escape}')

    expect(saveSection).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.queryByRole('textbox', { name: 'Rename section Produce' })).not.toBeInTheDocument()
  })

  it('keeps the previous name when an inline rename is left blank', async () => {
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Rename Lemons' }))
    await user.clear(screen.getByRole('textbox', { name: 'Rename Lemons' }))

    await user.tab()

    expect(saveCatalogItem).not.toHaveBeenCalled()
    expect(screen.queryByRole('textbox', { name: 'Rename Lemons' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hold Lemons to reorder' })).toBeInTheDocument()
  })

  it('keeps an inline rename open with an error when saving fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(saveSection).mockRejectedValueOnce(new Error('Store layout changed.'))
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Rename Produce' }))
    const input = screen.getByRole('textbox', { name: 'Rename section Produce' })
    await user.clear(input)
    await user.type(input, 'Fresh finds{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent('Store layout changed.')
    expect(input).toHaveValue('Fresh finds')
    expect(input).toHaveFocus()
    log.mockRestore()
  })

  it('adds an untitled item from a section header and edits its name in place', async () => {
    const { rerender } = render(
      <StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Add item to Bakery' }))
    expect(saveCatalogItem).toHaveBeenCalledExactlyOnceWith(
      'trader-joes',
      'Untitled item',
      'bakery',
      fixtureData.catalog,
      0,
    )

    const newItem = { id: 'new-item', name: 'Untitled item', sectionId: 'bakery', sortOrder: 0 }
    const data = { ...fixtureData, catalog: [...fixtureData.catalog, newItem], revision: 1 }
    rerender(<StoreManager storeName="Trader Joe's" data={data} isDisabled={false} onClose={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: 'Rename Untitled item' })
    expect(input).toHaveFocus()

    await user.keyboard('Sourdough{Enter}')

    expect(saveCatalogItem).toHaveBeenLastCalledWith(
      'trader-joes',
      'Sourdough',
      'bakery',
      data.catalog,
      1,
      newItem,
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rename Untitled item' })).toHaveFocus())
  })

  it('swaps the rename button for a save button that finishes the inline edit', async () => {
    render(<StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Rename Lemons' }))
    expect(screen.queryByRole('button', { name: 'Rename Lemons' })).not.toBeInTheDocument()
    const input = screen.getByRole('textbox', { name: 'Rename Lemons' })
    await user.clear(input)
    await user.type(input, 'Limes')

    await user.click(screen.getByRole('button', { name: 'Save Lemons' }))

    expect(saveCatalogItem).toHaveBeenCalledExactlyOnceWith(
      'trader-joes',
      'Limes',
      'produce',
      fixtureData.catalog,
      0,
      fixtureData.catalog[1],
    )
    expect(screen.queryByRole('textbox', { name: 'Rename Lemons' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rename Lemons' })).toHaveFocus())
  })

  it('adds an untitled section from the sections header and names it in place', async () => {
    const { rerender } = render(
      <StoreManager storeName="Trader Joe's" data={fixtureData} isDisabled={false} onClose={vi.fn()} />,
    )
    const user = userEvent.setup()
    expect(screen.getByRole('heading', { name: 'Sections' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add section' }))
    expect(saveSection).toHaveBeenCalledExactlyOnceWith(
      'trader-joes',
      'Untitled section',
      fixtureData.sections,
      0,
    )

    const newSection = { id: 'new-section', name: 'Untitled section', sortOrder: 3, itemCount: 0 }
    const data = { ...fixtureData, sections: [...fixtureData.sections, newSection], revision: 1 }
    rerender(<StoreManager storeName="Trader Joe's" data={data} isDisabled={false} onClose={vi.fn()} />)
    expect(screen.getByRole('textbox', { name: 'Rename section Untitled section' })).toHaveFocus()

    await user.keyboard('Deli{Enter}')

    expect(saveSection).toHaveBeenLastCalledWith('trader-joes', 'Deli', data.sections, 1, newSection)
  })
})

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { App } from './App'
import { saveCatalogItem, updateSelection } from './services/groceries'
import { signOutOfDevice } from './services/session'
import { fixtureData } from './test/fixtures'

vi.mock('./services/session', () => ({ signOutOfDevice: vi.fn() }))
vi.mock('./context/useAuth', () => ({
  useAuth: () => ({ user: { uid: 'buyer-one' }, isLoading: false, error: null }),
}))
const connectivity = vi.hoisted(() => ({ isOnline: true }))
vi.mock('./hooks/useConnectivity', () => ({ useConnectivity: () => connectivity.isOnline }))
const householdState = vi.hoisted(() => ({ invalidCount: 0 }))
vi.mock('./hooks/useHousehold', () => ({
  useHousehold: () => ({
    data: fixtureData,
    isLoading: false,
    isFromCache: false,
    invalidCount: householdState.invalidCount,
    error: null,
    retry: vi.fn(),
  }),
}))
vi.mock('./services/groceries', () => ({
  deleteCatalogItem: vi.fn(),
  removeEmptySection: vi.fn(),
  reorder: vi.fn(),
  resetList: vi.fn(),
  saveCatalogItem: vi.fn(),
  saveSection: vi.fn(),
  updateSelection: vi.fn(),
}))

beforeEach(() => {
  connectivity.isOnline = true
  householdState.invalidCount = 0
  vi.mocked(signOutOfDevice).mockReset().mockResolvedValue(undefined)
})

describe('App', () => {
  it('shows the Grocery List tab first and selected', () => {
    render(<App />)
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Grocery List 0', 'Catalog'])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
  })
  it('shows the offline state in the header', () => {
    connectivity.isOnline = false
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Offline Buyer')
    expect(screen.getAllByText('List changes will sync when you reconnect.')).toHaveLength(2)
  })

  it('pauses store changes but keeps shopping available while invalid rows are hidden', () => {
    householdState.invalidCount = 1
    render(<App />)
    expect(screen.getByText(/Some store items could not be read/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add item' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Manage store and catalog' })).toBeDisabled()
  })

  it('keeps the catalog usable while a selection is still syncing', async () => {
    vi.mocked(updateSelection).mockReturnValueOnce(new Promise(() => {}))
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Catalog' }))
    await user.click(screen.getByRole('button', { name: 'Add Lemons to Grocery List' }))

    expect(updateSelection).toHaveBeenCalledWith(fixtureData.list, 'lemons', { type: 'select' })
    expect(screen.getByRole('button', { name: 'Add Apples to Grocery List' })).toBeEnabled()
  })

  it('shows an error and keeps the row when the selection is rejected', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(updateSelection).mockRejectedValueOnce(new Error('Could not save.'))
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Catalog' }))
    await user.click(screen.getByRole('button', { name: 'Add Lemons to Grocery List' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save.')
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Add Lemons to Grocery List' }).closest('li'),
      ).not.toHaveClass('row-exiting'),
    )
    log.mockRestore()
  })

  it('can add an item through management without using the header shortcut', async () => {
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Manage store and catalog' }))
    const manager = screen.getByRole('dialog', { name: 'Your store, your route' })
    await user.click(within(manager).getByRole('button', { name: 'Add item to Produce' }))

    expect(saveCatalogItem).toHaveBeenCalledExactlyOnceWith(
      'Untitled item',
      'produce',
      fixtureData.catalog,
      0,
    )
  })

  it('requires confirmation for the labeled sign-out action and allows cancellation', async () => {
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(signOutOfDevice).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Stay signed in' }))
    expect(signOutOfDevice).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    const dialog = screen.getByRole('dialog', { name: 'Sign out?' })
    await user.click(within(dialog).getByRole('button', { name: 'Sign out' }))

    expect(signOutOfDevice).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('signs out while offline', async () => {
    connectivity.isOnline = false
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    const dialog = screen.getByRole('dialog', { name: 'Sign out?' })
    await user.click(within(dialog).getByRole('button', { name: 'Sign out' }))

    expect(signOutOfDevice).toHaveBeenCalledExactlyOnceWith(false)
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a retryable sign-out error inside the confirmation', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(signOutOfDevice).mockRejectedValueOnce(new Error('Could not sign out. Please try again.'))
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    const dialog = screen.getByRole('dialog', { name: 'Sign out?' })
    await user.click(within(dialog).getByRole('button', { name: 'Sign out' }))

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Could not sign out. Please try again.')
    await user.click(within(dialog).getByRole('button', { name: 'Sign out' }))
    expect(signOutOfDevice).toHaveBeenCalledTimes(2)
    log.mockRestore()
  })
})

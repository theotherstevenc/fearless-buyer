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
vi.mock('./hooks/useStores', () => ({
  useStores: () => ({
    stores: [
      { id: 'trader-joes', name: "Trader Joe's", sortOrder: 0, sectionCount: 3 },
      { id: 'target', name: 'Target', sortOrder: 1, sectionCount: 0 },
    ],
    isLoading: false,
    isFromCache: false,
    error: null,
    retry: vi.fn(),
  }),
}))
vi.mock('./hooks/useStoreData', () => ({
  useStoreData: (storeId: string) => ({
    data: { ...fixtureData, storeId },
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
  window.localStorage.clear()
  connectivity.isOnline = true
  householdState.invalidCount = 0
  vi.mocked(signOutOfDevice).mockReset().mockResolvedValue(undefined)
})

describe('App', () => {
  it('opens the first store and switches stores from the header', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: "Switch store. Current store: Trader Joe's" }))
    const dialog = screen.getByRole('dialog', { name: 'Stores' })
    await user.click(within(dialog).getByRole('button', { name: 'Shop at Target' }))

    expect(screen.queryByRole('dialog', { name: 'Stores' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Switch store. Current store: Target' })).toBeInTheDocument()
    expect(window.localStorage.getItem('fearless-buyer:storeId')).toBe('target')
  })
  it('opens the remembered store, and falls back to the first when it no longer exists', () => {
    window.localStorage.setItem('fearless-buyer:storeId', 'target')
    const { unmount } = render(<App />)
    expect(screen.getByRole('button', { name: 'Switch store. Current store: Target' })).toBeInTheDocument()
    unmount()

    window.localStorage.setItem('fearless-buyer:storeId', 'deleted-store')
    render(<App />)
    expect(
      screen.getByRole('button', { name: "Switch store. Current store: Trader Joe's" }),
    ).toBeInTheDocument()
  })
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

    expect(updateSelection).toHaveBeenCalledWith('trader-joes', fixtureData.list, 'lemons', {
      type: 'select',
    })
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
    const manager = screen.getByRole('dialog', { name: "Trader Joe's, your route" })
    await user.click(within(manager).getByRole('button', { name: 'Add item to Produce' }))

    expect(saveCatalogItem).toHaveBeenCalledExactlyOnceWith(
      'trader-joes',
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

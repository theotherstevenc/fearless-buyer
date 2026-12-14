import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { App } from './App'
import { saveCatalogItem, saveTripTiming, updateSelection } from './services/groceries'
import { signOutOfDevice } from './services/session'
import { fixtureData } from './test/fixtures'

vi.mock('./services/session', () => ({ signOutOfDevice: vi.fn() }))
vi.mock('./context/useAuth', () => ({
  useAuth: () => ({ user: { uid: 'buyer-one' }, isLoading: false, error: null }),
}))
const connectivity = vi.hoisted(() => ({ isOnline: true }))
vi.mock('./hooks/useConnectivity', () => ({ useConnectivity: () => connectivity.isOnline }))
const householdState = vi.hoisted(() => ({
  invalidCount: 0,
  isFromCache: false,
  hasPendingListWrites: false,
  isLoading: false,
  error: '',
  hasFinishedTrip: false,
}))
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
    data: householdState.isLoading
      ? null
      : {
          ...fixtureData,
          storeId,
          list: householdState.hasFinishedTrip
            ? {
                tripId: 'trip-id',
                items: { lemons: { quantity: 1, completed: true } },
                tripEvents: [{ id: 'check', before: false, after: true, at: 100 }],
              }
            : fixtureData.list,
        },
    isLoading: householdState.isLoading,
    isFromCache: householdState.isFromCache,
    hasPendingListWrites: householdState.hasPendingListWrites,
    invalidCount: householdState.invalidCount,
    error: householdState.error,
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
  saveTripTiming: vi.fn().mockResolvedValue(undefined),
  saveUsualAmount: vi.fn(),
  updateSelection: vi.fn(),
}))

beforeEach(() => {
  window.localStorage.clear()
  connectivity.isOnline = true
  householdState.invalidCount = 0
  householdState.isFromCache = false
  householdState.hasPendingListWrites = false
  householdState.hasFinishedTrip = false
  householdState.isLoading = false
  householdState.error = ''
  vi.mocked(saveTripTiming).mockClear()
  vi.mocked(signOutOfDevice).mockReset().mockResolvedValue(undefined)
})

describe('App', () => {
  it('opens the first store and switches stores from the header', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByText('Fearless Buyer'))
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
  it('shows the List tab first and selected', () => {
    render(<App />)
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(['List 0', 'Catalog'])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
  })
  it('shows the offline state in the header', () => {
    connectivity.isOnline = false
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Offline Buyer')
    expect(screen.getAllByText('List changes will sync when you reconnect.')).toHaveLength(2)
  })
  it('celebrates a pending offline finish immediately but saves it only after sync', async () => {
    householdState.hasFinishedTrip = true
    householdState.hasPendingListWrites = true
    connectivity.isOnline = false
    const { rerender } = render(<App />)

    expect(screen.getByText("Trader Joe's Wrapped")).toBeInTheDocument()
    expect(screen.getByText("Trader Joe's Wrapped").parentElement).toHaveTextContent(
      'a fearless flash, under 1 min',
    )
    expect(saveTripTiming).not.toHaveBeenCalled()

    connectivity.isOnline = true
    rerender(<App />)
    expect(saveTripTiming).not.toHaveBeenCalled()

    householdState.hasPendingListWrites = false
    rerender(<App />)
    await waitFor(() => expect(saveTripTiming).toHaveBeenCalledWith('trader-joes', 'trip-id'))
    expect(screen.queryByText('Your time may update after sync.')).not.toBeInTheDocument()
  })

  describe('loading notice', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('does not flash a loading message for a quick store switch or show the previous store', () => {
      const { rerender } = render(<App />)
      fireEvent.click(screen.getByText('Fearless Buyer'))
      householdState.isLoading = true
      fireEvent.click(screen.getByRole('button', { name: 'Shop at Target' }))

      expect(screen.queryByText('Loading your items...')).not.toBeInTheDocument()
      expect(screen.queryByRole('tab', { name: /List/ })).not.toBeInTheDocument()
      act(() => vi.advanceTimersByTime(250))
      householdState.isLoading = false
      rerender(<App />)
      act(() => vi.advanceTimersByTime(1000))

      expect(screen.queryByText('Loading your items...')).not.toBeInTheDocument()
      expect(screen.getByRole('tab', { name: /List/ })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Switch store. Current store: Target' })).toBeInTheDocument()
    })

    it('shows the message for a longer load and hides it immediately when data arrives', () => {
      householdState.isLoading = true
      const { rerender } = render(<App />)
      expect(screen.queryByText('Loading your items...')).not.toBeInTheDocument()

      act(() => vi.advanceTimersByTime(500))
      expect(screen.getByText('Loading your items...')).toBeInTheDocument()
      householdState.isLoading = false
      rerender(<App />)
      expect(screen.queryByText('Loading your items...')).not.toBeInTheDocument()
      expect(screen.getByRole('tab', { name: /List/ })).toBeInTheDocument()
    })

    it('shows load errors immediately without a delayed loading message', () => {
      householdState.isLoading = true
      householdState.error = 'Could not load this store. Please try again.'
      render(<App />)

      expect(screen.getByRole('alert')).toHaveTextContent('Could not load this store. Please try again.')
      act(() => vi.advanceTimersByTime(500))
      expect(screen.queryByText('Loading your items...')).not.toBeInTheDocument()
    })
  })

  describe('connection notice', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('does not flash the notice while a store briefly loads from cache', () => {
      const { rerender } = render(<App />)
      householdState.isFromCache = true
      rerender(<App />)

      expect(screen.queryByText('Connecting - showing saved data.')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Add item' })).toBeDisabled()
      act(() => vi.advanceTimersByTime(250))
      householdState.isFromCache = false
      rerender(<App />)
      act(() => vi.advanceTimersByTime(1000))

      expect(screen.queryByText('Connecting - showing saved data.')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Add item' })).toBeEnabled()
    })

    it('shows a persistent connection delay and clears it immediately when synced', () => {
      householdState.isFromCache = true
      const { rerender } = render(<App />)

      expect(screen.queryByText('Connecting - showing saved data.')).not.toBeInTheDocument()
      act(() => vi.advanceTimersByTime(1000))
      expect(screen.getAllByText('Connecting - showing saved data.')).toHaveLength(2)

      householdState.isFromCache = false
      rerender(<App />)
      expect(screen.queryByText('Connecting - showing saved data.')).not.toBeInTheDocument()

      householdState.isFromCache = true
      rerender(<App />)
      expect(screen.queryByText('Connecting - showing saved data.')).not.toBeInTheDocument()
    })

    it('shows offline messaging immediately and starts a fresh delay on reconnect', () => {
      householdState.isFromCache = true
      const { rerender } = render(<App />)
      act(() => vi.advanceTimersByTime(500))

      connectivity.isOnline = false
      rerender(<App />)
      expect(screen.getAllByText('List changes will sync when you reconnect.')).toHaveLength(2)
      act(() => vi.advanceTimersByTime(1000))

      connectivity.isOnline = true
      rerender(<App />)
      expect(screen.queryByText('Connecting - showing saved data.')).not.toBeInTheDocument()
      act(() => vi.advanceTimersByTime(1000))
      expect(screen.getAllByText('Connecting - showing saved data.')).toHaveLength(2)
    })
  })

  it('pauses store changes but keeps shopping available while invalid rows are hidden', async () => {
    householdState.invalidCount = 1
    render(<App />)
    expect(screen.getByText(/Some store items could not be read/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add item' })).toBeDisabled()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: "Switch store. Current store: Trader Joe's" }))
    expect(screen.getByRole('button', { name: 'Manage items & layout' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Shop at Target' })).toBeEnabled()
  })

  it('keeps the catalog usable while a selection is still syncing', async () => {
    vi.mocked(updateSelection).mockReturnValueOnce(new Promise(() => {}))
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Catalog' }))
    await user.click(screen.getByRole('button', { name: 'Add Lemons to List' }))

    expect(updateSelection).toHaveBeenCalledWith('trader-joes', fixtureData.list, 'lemons', {
      type: 'select',
      amount: { quantity: 1, unit: 'count' },
    })
    expect(screen.getByRole('button', { name: 'Add Apples to List' })).toBeEnabled()
  })

  it('shows an error and keeps the row when the selection is rejected', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(updateSelection).mockRejectedValueOnce(new Error('Could not save.'))
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Catalog' }))
    await user.click(screen.getByRole('button', { name: 'Add Lemons to List' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save.')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Add Lemons to List' }).closest('li')).not.toHaveClass(
        'row-exiting',
      ),
    )
    log.mockRestore()
  })

  it('can add an item through management without using the header shortcut', async () => {
    render(<App />)
    const user = userEvent.setup()
    const header = screen.getByRole('banner')
    expect(within(header).getAllByRole('button')).toHaveLength(2)
    expect(within(header).getByRole('button', { name: 'Add item' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Switch store. Current store: Trader Joe's" }))
    await user.click(screen.getByRole('button', { name: 'Manage items & layout' }))
    expect(screen.queryByRole('dialog', { name: 'Stores' })).not.toBeInTheDocument()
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

  it('opens management for the remembered store from the switcher', async () => {
    window.localStorage.setItem('fearless-buyer:storeId', 'target')
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Switch store. Current store: Target' }))
    await user.click(screen.getByRole('button', { name: 'Manage items & layout' }))

    const manager = screen.getByRole('dialog', { name: 'Target, your route' })
    expect(manager.contains(document.activeElement)).toBe(true)
    expect(screen.queryByRole('dialog', { name: 'Stores' })).not.toBeInTheDocument()
    await user.click(within(manager).getByRole('button', { name: 'Close dialog' }))
    expect(screen.getByRole('button', { name: 'Switch store. Current store: Target' })).toHaveFocus()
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

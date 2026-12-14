import * as Tabs from '@radix-ui/react-tabs'
import { FirebaseError } from 'firebase/app'
import { LogOut } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { AppHeader } from './components/AppHeader'
import { CatalogTab } from './components/CatalogTab'
import { ConfirmDialog } from './components/ConfirmDialog'
import { GroceryListTab } from './components/GroceryListTab'
import { ItemEditor } from './components/ItemEditor'
import { LoginPage } from './components/LoginPage'
import { StoreManager } from './components/StoreManager'
import { StorePicker } from './components/StorePicker'
import { useAuth } from './context/useAuth'
import { useCatalogSort } from './hooks/useCatalogSort'
import { useConnectivity } from './hooks/useConnectivity'
import { useCurrentStore } from './hooks/useCurrentStore'
import { useDelayedVisibility } from './hooks/useDelayedVisibility'
import { useIsScrolled } from './hooks/useIsScrolled'
import { useIsScrolledDown } from './hooks/useIsScrolledDown'
import { useOperation } from './hooks/useOperation'
import { useStoreData } from './hooks/useStoreData'
import { useStores } from './hooks/useStores'
import { getAmount } from './lib/amounts'
import { getErrorMessage } from './lib/groceries'
import { getTripId, getTripTiming } from './lib/tripTiming'
import type { Amount, CatalogItem } from './schemas/models'
import { resetList, saveTripTiming, saveUsualAmount, updateSelection } from './services/groceries'
import { signOutOfDevice } from './services/session'

type ListAction = Parameters<typeof updateSelection>[3]

// Keep in sync with the .row-exiting animation in index.css.
const CATALOG_EXIT_DURATION_MS = 450
const CONNECTION_NOTICE_DELAY_MS = 1000
const LOADING_NOTICE_DELAY_MS = 500

const getExitDurationMs = (): number =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : CATALOG_EXIT_DURATION_MS

// Sign-out failures come from Firebase internals, so a plain retry message is clearer than the code.
const getSignOutMessage = (error: unknown): string =>
  error instanceof FirebaseError ? 'Could not sign out. Please try again.' : getErrorMessage(error)

interface HouseholdAppProps {
  userId: string
}

const HouseholdApp = ({ userId }: HouseholdAppProps) => {
  const stores = useStores(userId)
  const { store, selectStore } = useCurrentStore(stores.stores)
  const { alphabeticalStoreIds, toggleAlphabetical } = useCatalogSort()
  const storeData = useStoreData(store?.id ?? null)
  const isOnline = useConnectivity()
  const isScrolledDown = useIsScrolledDown()
  const isScrolled = useIsScrolled()
  const [tab, setTab] = useState('list')
  const { run, isBusy, error, fail, clearError } = useOperation()
  const [notice, setNotice] = useState('')
  const [exitingItems, setExitingItems] = useState<CatalogItem[]>([])
  const [isAddingItem, setIsAddingItem] = useState(false)
  const [managementSource, setManagementSource] = useState<'catalog' | 'picker' | null>(null)
  const storeSwitchRef = useRef<HTMLButtonElement>(null)
  const [isLogoutOpen, setIsLogoutOpen] = useState(false)
  const [isPickingStore, setIsPickingStore] = useState(false)
  const lastArchivedTripRef = useRef<string | null>(null)

  // Right after a switch, the previous store's data is still in state until the new listeners
  // report, so only show data that belongs to the current store.
  const data = storeData.data && storeData.data.storeId === store?.id ? storeData.data : null
  const list = data?.list
  const storeId = data?.storeId
  const tripId = list ? getTripId(list) : undefined
  const tripTiming = useMemo(() => (list ? getTripTiming(list) : null), [list])
  const hasTripTiming = tripTiming !== null
  const isTripTimingProvisional = !isOnline || storeData.isFromCache || storeData.hasPendingListWrites
  useEffect(() => {
    if (!storeId || !tripId || !hasTripTiming || isTripTimingProvisional) return
    const tripKey = `${storeId}/${tripId}`
    if (lastArchivedTripRef.current === tripKey) return
    let isCurrent = true
    void saveTripTiming(storeId, tripId).then(
      () => {
        lastArchivedTripRef.current = tripKey
      },
      (failure: unknown) => {
        if (isCurrent) {
          fail(
            failure,
            'Shopping time save failed',
            () => 'Could not save your shopping time yet. Switch stores or reload to retry.',
          )
        }
      },
    )
    return () => {
      isCurrent = false
    }
  }, [storeId, tripId, hasTripTiming, isTripTimingProvisional, fail])
  const isFromCache = stores.isFromCache || storeData.isFromCache
  const loadError = stores.error || storeData.error
  const isLoading = stores.isLoading || storeData.isLoading || (!!store && !data && !loadError)
  const isConnecting = isOnline && isFromCache && !loadError
  // New store listeners briefly report cached data even with a healthy connection.
  const isConnectionSlow = useDelayedVisibility(isConnecting, CONNECTION_NOTICE_DELAY_MS)
  const isLoadingSlow = useDelayedVisibility(isLoading && !loadError, LOADING_NOTICE_DELAY_MS)

  const retry = () => {
    stores.retry()
    storeData.retry()
  }
  const handleSelectStore = (storeId: string) => {
    if (storeId === store?.id) return
    selectStore(storeId)
    setTab('list')
    setNotice('')
    setExitingItems([])
    clearError()
  }
  // New list is a server transaction; the confirm button is disabled while offline or connecting.
  const handleReset = (): Promise<boolean> => {
    if (!data) return Promise.resolve(false)
    setNotice('')
    return run(async () => {
      await resetList(data.storeId)
      setNotice('New list ready. Choose your items.')
    }, 'Grocery operation failed')
  }
  // Signing out is local to this device, so it is allowed while offline. Online, it first waits
  // briefly for this device's changes to sync, then clears the cache.
  const handleSignOut = (): Promise<boolean> =>
    run(() => signOutOfDevice(isOnline), 'Sign-out failed', getSignOutMessage)
  // List changes apply on this device immediately and sync in the background, so they never
  // wait on the network or lock the screen. A rejected write is rolled back by Firestore.
  const changeList = (itemId: string, action: ListAction): Promise<boolean> => {
    if (!data) return Promise.resolve(false)
    clearError()
    setNotice('')
    return updateSelection(data.storeId, data.list, itemId, action).then(
      () => true,
      (failure: unknown) => {
        fail(failure, 'Grocery list change failed', (error) =>
          error instanceof FirebaseError && error.code === 'permission-denied'
            ? 'Could not save this change. The list may have changed on another device.'
            : getErrorMessage(error),
        )
        return false
      },
    )
  }
  const handleSelect = async (item: CatalogItem): Promise<boolean> => {
    let hasFailed = false
    void changeList(item.id, { type: 'select', amount: getAmount(item) }).then((success) => {
      hasFailed = !success
    })
    setExitingItems((items) => [...items, item])
    await new Promise((resolve) => setTimeout(resolve, getExitDurationMs()))
    setExitingItems((items) => items.filter((exiting) => exiting.id !== item.id))
    return !hasFailed
  }
  // Like list changes, a usual amount applies on this device immediately and syncs in the background.
  const handleSaveAmount = (item: CatalogItem, amount: Amount): Promise<boolean> => {
    if (!data) return Promise.resolve(false)
    clearError()
    setNotice('')
    return saveUsualAmount(data.storeId, item.id, amount).then(
      () => true,
      (failure: unknown) => {
        fail(failure, 'Usual amount change failed')
        return false
      },
    )
  }
  // Store management and list resets still use server transactions, so they need a live connection.
  // Pending list writes don't block them: transactions read from the server, and gating on
  // pending writes made these buttons flicker on every selection.
  const disabled = isBusy || !isOnline || isFromCache
  // Management writes are computed from the visible rows, so they pause while any are hidden as invalid.
  const hasInvalidRows = storeData.invalidCount > 0
  const isStoreDisabled = disabled || hasInvalidRows
  const count = data ? Object.keys(data.list.items).length : 0
  const connectionMessage = !isOnline
    ? 'List changes will sync when you reconnect.'
    : isConnecting && isConnectionSlow
      ? 'Connecting - showing saved data.'
      : ''
  return (
    // The root is the <main> element, so the sticky bar's containing block spans the whole page.
    <Tabs.Root asChild value={tab} onValueChange={setTab}>
      <main className={`app-shell ${isBusy ? 'is-saving' : ''}`}>
        <div
          className={`app-bar ${isScrolledDown ? 'is-condensed' : ''} ${isScrolled ? 'has-content-beneath' : ''}`}
        >
          <AppHeader
            isOnline={isOnline}
            storeName={store?.name}
            isAddDisabled={isStoreDisabled || !data || data.sections.length === 0}
            storeSwitchRef={storeSwitchRef}
            onAdd={() => setIsAddingItem(true)}
            onSwitchStore={() => {
              if (stores.stores) setIsPickingStore(true)
            }}
          />
          {connectionMessage && (
            <p className="connection-status" aria-hidden="true">
              {connectionMessage}
            </p>
          )}
          {data && (
            <Tabs.List className="tabs" aria-label="Shopping views">
              <Tabs.Trigger className="tab-button" value="list">
                List <span className="tab-count">{count}</span>
              </Tabs.Trigger>
              <Tabs.Trigger className="tab-button" value="catalog">
                Catalog
              </Tabs.Trigger>
            </Tabs.List>
          )}
        </div>
        {/* The status strip is visual; this announces changes to screen readers. */}
        <div className="sr-only" role="status" aria-live="polite">
          {connectionMessage}
        </div>
        {(error || loadError) && !isLogoutOpen && (
          <div className="error mb-4" role="alert">
            {error || loadError}
            {loadError && (
              <button className="button-quiet ml-2" onClick={retry}>
                Retry
              </button>
            )}
          </div>
        )}
        <div className="notice" role="status" aria-live="polite">
          {notice}
        </div>
        {hasInvalidRows && (
          <p className="warning" role="status">
            Some store items could not be read and are hidden. Store changes are paused until they are fixed.
            Shopping still works.
          </p>
        )}
        {isLoadingSlow && (
          <p role="status" className="empty-state">
            Loading your items...
          </p>
        )}
        {stores.stores?.length === 0 && (
          <div className="empty-state">
            <p>No stores yet. Add one to start shopping.</p>
            <button className="button-primary mt-4" onClick={() => setIsPickingStore(true)}>
              Add a store
            </button>
          </div>
        )}
        {data && (
          <>
            <Tabs.Content value="list" className="tab-content">
              <GroceryListTab
                data={data}
                isBusy={isBusy}
                isResetDisabled={disabled}
                isTripTimingProvisional={isTripTimingProvisional}
                storeName={store?.name}
                tripTiming={tripTiming}
                onChoose={() => setTab('catalog')}
                onComplete={(id, completed) => changeList(id, { type: 'complete', completed })}
                onRemove={(id) => changeList(id, { type: 'remove' })}
                onReset={handleReset}
              />
            </Tabs.Content>
            <Tabs.Content value="catalog" className="tab-content">
              <CatalogTab
                data={data}
                isBusy={isBusy}
                isAlphabetical={alphabeticalStoreIds.has(data.storeId)}
                exitingItems={exitingItems}
                onSelect={handleSelect}
                onSaveAmount={handleSaveAmount}
                onManage={() => setManagementSource('catalog')}
              />
            </Tabs.Content>
          </>
        )}
        {data && isAddingItem && <ItemEditor data={data} onClose={() => setIsAddingItem(false)} />}
        {data && store && managementSource && (
          <StoreManager
            data={data}
            storeName={store.name}
            isDisabled={isStoreDisabled}
            onClose={() => setManagementSource(null)}
            restoreFocusRef={managementSource === 'picker' ? storeSwitchRef : undefined}
          />
        )}
        {stores.stores && isPickingStore && (
          <StorePicker
            stores={stores.stores}
            currentStoreId={store?.id}
            isAdminDisabled={disabled}
            isManageDisabled={isStoreDisabled || !data}
            alphabeticalStoreIds={alphabeticalStoreIds}
            onToggleAlphabetical={toggleAlphabetical}
            onManage={() => {
              setIsPickingStore(false)
              setManagementSource('picker')
            }}
            onSelect={handleSelectStore}
            onClose={() => setIsPickingStore(false)}
          />
        )}
        <footer className="app-footer">
          <p>Made for your household. No aisle numbers required.</p>
          <button
            className="button-quiet mt-2"
            disabled={isBusy}
            onClick={() => {
              clearError()
              setIsLogoutOpen(true)
            }}
          >
            <LogOut size={18} aria-hidden="true" />
            Sign out
          </button>
        </footer>
        <ConfirmDialog
          isOpen={isLogoutOpen}
          title="Sign out?"
          description="Your list will be here when you sign back in."
          cancelLabel="Stay signed in"
          confirmLabel="Sign out"
          busyConfirmLabel="Signing out…"
          error={error}
          isBusy={isBusy}
          onCancel={() => setIsLogoutOpen(false)}
          onConfirm={() => void handleSignOut()}
        />
      </main>
    </Tabs.Root>
  )
}

export const App = () => {
  const { user, isLoading, error } = useAuth()
  if (error)
    return (
      <main className="login-shell">
        <p className="error" role="alert">
          {error}
        </p>
      </main>
    )
  if (isLoading)
    return (
      <main className="login-shell" role="status">
        Checking your login...
      </main>
    )
  return user ? <HouseholdApp key={user.uid} userId={user.uid} /> : <LoginPage />
}

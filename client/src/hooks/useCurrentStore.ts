import { useCallback, useState } from 'react'

import { readSelectedStoreId, writeSelectedStoreId } from '../lib/storeSelection'
import type { Store } from '../schemas/models'

interface CurrentStoreResult {
  /** The chosen store, or the first store when nothing (or a deleted store) was chosen. */
  store: Store | null
  selectStore: (storeId: string) => void
}

/** The store this device is shopping at, remembered between visits. */
export const useCurrentStore = (stores: Store[] | null): CurrentStoreResult => {
  const [selectedId, setSelectedId] = useState(readSelectedStoreId)
  const selectStore = useCallback((storeId: string) => {
    writeSelectedStoreId(storeId)
    setSelectedId(storeId)
  }, [])
  const store = stores?.find((candidate) => candidate.id === selectedId) ?? stores?.[0] ?? null
  return { store, selectStore }
}

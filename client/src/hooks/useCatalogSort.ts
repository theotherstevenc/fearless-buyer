import { useCallback, useState } from 'react'

import { readAlphabeticalStoreIds, writeAlphabeticalStoreIds } from '../lib/catalogSort'

interface CatalogSortResult {
  /** Stores whose catalog this device sorts A–Z; the rest use store order. */
  alphabeticalStoreIds: ReadonlySet<string>
  toggleAlphabetical: (storeId: string) => void
}

/** Which catalogs this device sorts A–Z, remembered between visits. */
export const useCatalogSort = (): CatalogSortResult => {
  const [alphabeticalStoreIds, setAlphabeticalStoreIds] = useState(readAlphabeticalStoreIds)
  const toggleAlphabetical = useCallback(
    (storeId: string) => {
      const next = new Set(alphabeticalStoreIds)
      if (!next.delete(storeId)) next.add(storeId)
      writeAlphabeticalStoreIds(next)
      setAlphabeticalStoreIds(next)
    },
    [alphabeticalStoreIds],
  )
  return { alphabeticalStoreIds, toggleAlphabetical }
}

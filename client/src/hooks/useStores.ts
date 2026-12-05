import { onSnapshot } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'

import { getErrorMessage } from '../lib/groceries'
import { reportError } from '../lib/reportError'
import { householdSchema, storeSchema } from '../schemas/models'
import type { Store } from '../schemas/models'
import { householdRef, storesRef } from '../services/groceries'
import { parseRows, SNAPSHOT_OPTIONS } from './useStoreData'

interface StoresResult {
  /** Stores in display order (`sortOrder`, then name). Null until membership and stores load. */
  stores: Store[] | null
  isLoading: boolean
  isFromCache: boolean
  error: string | null
  retry: () => void
}

export const sortStores = (stores: Store[]): Store[] =>
  [...stores].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  )

/** Checks household membership and lists the household's stores, live. */
export const useStores = (userId: string): StoresResult => {
  const [state, setState] = useState<Omit<StoresResult, 'retry'>>({
    stores: null,
    isLoading: true,
    isFromCache: true,
    error: null,
  })
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    let disposed = false
    let failed = false
    let isMember: boolean | null = null
    let stores: Store[] | null = null
    const cached = { household: true, stores: true }
    setState({ stores: null, isLoading: true, isFromCache: true, error: null })

    const fail = (error: unknown) => {
      if (disposed) return
      failed = true
      reportError('Household subscription failed', error)
      setState({ stores: null, isLoading: false, isFromCache: true, error: getErrorMessage(error, 'load') })
    }
    const publish = () => {
      if (disposed || failed || !isMember || !stores) return
      setState({
        stores,
        isLoading: false,
        isFromCache: cached.household || cached.stores,
        error: null,
      })
    }

    const unsubscribes = [
      onSnapshot(
        householdRef,
        SNAPSHOT_OPTIONS,
        (snapshot) => {
          try {
            if (!snapshot.exists())
              throw new Error('Household setup is incomplete. Create the household first.')
            if (!householdSchema.parse(snapshot.data()).memberUids.includes(userId))
              throw new Error('Your account is not a household member.')
          } catch (error) {
            fail(error)
            return
          }
          isMember = true
          cached.household = snapshot.metadata.fromCache
          publish()
        },
        fail,
      ),
      onSnapshot(
        storesRef,
        SNAPSHOT_OPTIONS,
        (snapshot) => {
          // Invalid store documents are logged and hidden; their data stays untouched.
          stores = sortStores(parseRows(snapshot.docs, storeSchema).rows)
          cached.stores = snapshot.metadata.fromCache
          publish()
        },
        fail,
      ),
    ]
    return () => {
      disposed = true
      unsubscribes.forEach((unsubscribe) => unsubscribe())
    }
  }, [userId, attempt])
  return { ...state, retry }
}

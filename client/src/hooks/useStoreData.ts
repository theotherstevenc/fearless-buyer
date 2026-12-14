import { onSnapshot } from 'firebase/firestore'
import type { QueryDocumentSnapshot, SnapshotMetadata } from 'firebase/firestore'
import { useCallback, useEffect, useState } from 'react'
import type { z } from 'zod'

import { getErrorMessage } from '../lib/groceries'
import { reportError } from '../lib/reportError'
import { activeListSchema, catalogItemSchema, orderingSchema, sectionSchema } from '../schemas/models'
import type { StoreData } from '../schemas/models'
import { getStoreRefs } from '../services/groceries'

interface StoreDataResult {
  data: StoreData | null
  isLoading: boolean
  isFromCache: boolean
  hasPendingListWrites: boolean
  /** Section and catalog documents that failed validation and are hidden. */
  invalidCount: number
  error: string | null
  retry: () => void
}

type SnapshotKey = 'sections' | 'catalog' | 'list' | 'order'
const REQUIRED_KEYS: SnapshotKey[] = ['sections', 'catalog', 'list', 'order']
export const SNAPSHOT_OPTIONS = { includeMetadataChanges: true }

interface ParsedRows<T> {
  rows: (T & { id: string })[]
  invalidCount: number
}

// One bad row should not hide the whole store, so invalid rows are logged and skipped.
export const parseRows = <T>(docs: QueryDocumentSnapshot[], schema: z.ZodType<T>): ParsedRows<T> => {
  const rows: (T & { id: string })[] = []
  let invalidCount = 0
  for (const doc of docs) {
    const result = schema.safeParse(doc.data())
    if (result.success) {
      rows.push({ ...result.data, id: doc.id })
    } else {
      invalidCount += 1
      reportError(`Skipped invalid document ${doc.ref.path}`, result.error)
    }
  }
  return { rows, invalidCount }
}

/** Live sections, catalog, list, and ordering for one store. Membership is checked by `useStores`. */
export const useStoreData = (storeId: string | null): StoreDataResult => {
  const [state, setState] = useState<Omit<StoreDataResult, 'retry'>>({
    data: null,
    isLoading: true,
    isFromCache: true,
    hasPendingListWrites: false,
    invalidCount: 0,
    error: null,
  })
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    if (!storeId) {
      setState({
        data: null,
        isLoading: false,
        isFromCache: false,
        hasPendingListWrites: false,
        invalidCount: 0,
        error: null,
      })
      return
    }
    let disposed = false
    let failed = false
    const cached = new Map<SnapshotKey, boolean>()
    const invalid = { sections: 0, catalog: 0 }
    let hasPendingListWrites = false
    const { sectionsRef, catalogRef, listRef, orderRef } = getStoreRefs(storeId)
    const data: StoreData = { storeId, sections: [], catalog: [], list: { items: {} }, revision: 0 }
    setState({
      data: null,
      isLoading: true,
      isFromCache: true,
      hasPendingListWrites: false,
      invalidCount: 0,
      error: null,
    })

    const fail = (error: unknown) => {
      if (disposed) return
      failed = true
      reportError('Store subscription failed', error)
      setState((current) => ({
        ...current,
        data: null,
        isLoading: false,
        error: getErrorMessage(error, 'load'),
      }))
    }
    const handle = (key: SnapshotKey, metadata: SnapshotMetadata, apply: () => void) => {
      try {
        apply()
      } catch (error) {
        fail(error)
        return
      }
      cached.set(key, metadata.fromCache)
      if (disposed || failed || cached.size !== REQUIRED_KEYS.length) return
      setState({
        data: { ...data },
        isLoading: false,
        isFromCache: [...cached.values()].some(Boolean),
        hasPendingListWrites,
        invalidCount: invalid.sections + invalid.catalog,
        error: null,
      })
    }

    const unsubscribes = [
      onSnapshot(
        sectionsRef,
        SNAPSHOT_OPTIONS,
        (snapshot) =>
          handle('sections', snapshot.metadata, () => {
            const parsed = parseRows(snapshot.docs, sectionSchema)
            data.sections = parsed.rows
            invalid.sections = parsed.invalidCount
          }),
        fail,
      ),
      onSnapshot(
        catalogRef,
        SNAPSHOT_OPTIONS,
        (snapshot) =>
          handle('catalog', snapshot.metadata, () => {
            const parsed = parseRows(snapshot.docs, catalogItemSchema)
            data.catalog = parsed.rows
            invalid.catalog = parsed.invalidCount
          }),
        fail,
      ),
      onSnapshot(
        listRef,
        SNAPSHOT_OPTIONS,
        (snapshot) =>
          handle('list', snapshot.metadata, () => {
            if (!snapshot.exists())
              throw new Error('Store setup is incomplete. Create the active list first.')
            data.list = activeListSchema.parse(snapshot.data())
            hasPendingListWrites = snapshot.metadata.hasPendingWrites
          }),
        fail,
      ),
      onSnapshot(
        orderRef,
        SNAPSHOT_OPTIONS,
        (snapshot) =>
          handle('order', snapshot.metadata, () => {
            if (!snapshot.exists())
              throw new Error('Store setup is incomplete. Create the ordering record first.')
            data.revision = orderingSchema.parse(snapshot.data()).revision
          }),
        fail,
      ),
    ]
    return () => {
      disposed = true
      unsubscribes.forEach((unsubscribe) => unsubscribe())
    }
  }, [storeId, attempt])
  return { ...state, retry }
}

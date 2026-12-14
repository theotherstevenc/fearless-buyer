import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'

import { db } from '../lib/firebase'
import { activeListSchema, nameSchema, storeSchema } from '../schemas/models'
import type { Store } from '../schemas/models'
import { archiveTripTiming, getStoreRefs, newActiveList, storesRef } from './groceries'

// Store writes run as transactions so they need a connection, like the other management writes.
// Each store has its own ordering revision, so store-level edits don't touch it.

/** Creates an empty store, with its empty list and ordering record, at the end of the store list. */
export const createStore = async (name: string, stores: Store[]): Promise<string> => {
  const cleanName = nameSchema.parse(name)
  const { storeRef, listRef, orderRef } = getStoreRefs(doc(storesRef).id)
  const sortOrder = Math.max(-1, ...stores.map((store) => store.sortOrder)) + 1
  const list = newActiveList()
  await runTransaction(db, async (transaction) => {
    await transaction.get(storeRef)
    transaction.set(storeRef, {
      ...storeSchema.parse({ name: cleanName, sortOrder, sectionCount: 0 }),
      updatedAt: serverTimestamp(),
    })
    transaction.set(listRef, list)
    transaction.set(orderRef, { revision: 0 })
  })
  return storeRef.id
}

export const renameStore = async (store: Store, name: string): Promise<void> => {
  const cleanName = nameSchema.parse(name)
  const { storeRef } = getStoreRefs(store.id)
  await runTransaction(db, async (transaction) => {
    const current = await transaction.get(storeRef)
    if (!current.exists()) throw new Error('This store no longer exists.')
    transaction.update(storeRef, { name: cleanName, updatedAt: serverTimestamp() })
  })
}

/** Deletes a store with no sections, along with its list and ordering record. */
export const deleteEmptyStore = async (store: Store, stores: Store[]): Promise<void> => {
  if (stores.length <= 1) throw new Error('Keep at least one store.')
  const { storeRef, listRef, orderRef } = getStoreRefs(store.id)
  await runTransaction(db, async (transaction) => {
    const current = await transaction.get(storeRef)
    if (!current.exists()) throw new Error('This store was already removed.')
    if (storeSchema.parse(current.data()).sectionCount !== 0) {
      throw new Error("Remove this store's sections in the store manager before deleting it.")
    }
    const snapshot = await transaction.get(listRef)
    if (snapshot.exists())
      await archiveTripTiming(transaction, storeRef, activeListSchema.parse(snapshot.data()))
    transaction.delete(storeRef)
    transaction.delete(listRef)
    transaction.delete(orderRef)
  })
}

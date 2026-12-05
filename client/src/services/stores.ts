import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'

import { EMPTY_LIST } from '../lib/groceries'
import { db } from '../lib/firebase'
import { nameSchema, storeSchema } from '../schemas/models'
import type { Store } from '../schemas/models'
import { getStoreRefs, storesRef } from './groceries'

// Store writes run as transactions so they need a connection, like the other management writes.
// Each store has its own ordering revision, so store-level edits don't touch it.

/** Creates an empty store, with its empty list and ordering record, at the end of the store list. */
export const createStore = async (name: string, stores: Store[]): Promise<string> => {
  const cleanName = nameSchema.parse(name)
  const { storeRef, listRef, orderRef } = getStoreRefs(doc(storesRef).id)
  const sortOrder = Math.max(-1, ...stores.map((store) => store.sortOrder)) + 1
  await runTransaction(db, async (transaction) => {
    await transaction.get(storeRef)
    transaction.set(storeRef, {
      ...storeSchema.parse({ name: cleanName, sortOrder, sectionCount: 0 }),
      updatedAt: serverTimestamp(),
    })
    transaction.set(listRef, EMPTY_LIST)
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
    transaction.delete(storeRef)
    transaction.delete(listRef)
    transaction.delete(orderRef)
  })
}

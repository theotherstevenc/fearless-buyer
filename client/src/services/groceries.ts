import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  FieldPath,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import type { CollectionReference, DocumentReference, Transaction } from 'firebase/firestore'

import { changeSelection, EMPTY_LIST, StaleRevisionError } from '../lib/groceries'
import { db, householdId } from '../lib/firebase'
import { isDefaultAmount } from '../lib/amounts'
import { getTripId, getTripTiming } from '../lib/tripTiming'
import {
  activeListSchema,
  amountSchema,
  catalogItemSchema,
  nameSchema,
  orderingSchema,
  priceCentsSchema,
  sectionSchema,
  selectionSchema,
  storeSchema,
} from '../schemas/models'
import type { ActiveList, Amount, CatalogItem, Section, Selection, TripEvent } from '../schemas/models'

export const householdRef = doc(db, 'households', householdId)
export const storesRef = collection(householdRef, 'stores')

export interface StoreRefs {
  storeRef: DocumentReference
  sectionsRef: CollectionReference
  catalogRef: CollectionReference
  listRef: DocumentReference
  orderRef: DocumentReference
}

/** Everything a store owns lives under `households/{householdId}/stores/{storeId}`. */
export const getStoreRefs = (storeId: string): StoreRefs => {
  const storeRef = doc(storesRef, storeId)
  return {
    storeRef,
    sectionsRef: collection(storeRef, 'sections'),
    catalogRef: collection(storeRef, 'catalog'),
    listRef: doc(storeRef, 'shoppingLists', 'active'),
    orderRef: doc(storeRef, 'metadata', 'ordering'),
  }
}

type ListAction = Parameters<typeof changeSelection>[2]

const listWrite = (list: ActiveList, itemId: string, selection: Selection | undefined) => {
  const before = list.items[itemId]?.completed ?? null
  const after = selection?.completed ?? null
  const fields = [
    new FieldPath('items', itemId),
    selection ?? deleteField(),
    'changedItemId',
    itemId,
    'writeTripId',
    getTripId(list),
  ] as const
  if (before === after) return fields
  const event: TripEvent = { id: doc(storesRef).id, before, after, at: Date.now() }
  return [...fields, 'tripEvents', arrayUnion(event)] as const
}

// A plain write (not a transaction) so Firestore shows the change on this device immediately and
// syncs it in the background, including while offline. The item and its timing event change together.
export const updateSelection = async (
  storeId: string,
  list: ActiveList,
  itemId: string,
  action: ListAction,
): Promise<void> => {
  if (action.type === 'quantity') selectionSchema.shape.quantity.parse(action.quantity)
  if (action.type === 'select' && action.amount) amountSchema.parse(action.amount)
  const updated = changeSelection(list, itemId, action)
  const [field, value, ...fields] = listWrite(list, itemId, updated.items[itemId])
  await updateDoc(getStoreRefs(storeId).listRef, field, value, ...fields)
}

// Like list changes, a plain write so it applies offline. The usual amount isn't part of the
// store layout, so it doesn't bump the layout revision. The default amount removes both fields.
export const saveUsualAmount = async (storeId: string, itemId: string, amount: Amount): Promise<void> => {
  const { quantity, unit } = amountSchema.parse(amount)
  const isDefault = isDefaultAmount({ quantity, unit })
  await updateDoc(doc(getStoreRefs(storeId).catalogRef, itemId), {
    quantity: isDefault ? deleteField() : quantity,
    unit: isDefault ? deleteField() : unit,
  })
}

// Like the usual amount, the price isn't part of the store layout: a plain write with no revision
// bump. `undefined` removes the price.
export const savePrice = async (
  storeId: string,
  itemId: string,
  priceCents: number | undefined,
): Promise<void> => {
  await updateDoc(doc(getStoreRefs(storeId).catalogRef, itemId), {
    priceCents: priceCents === undefined ? deleteField() : priceCentsSchema.parse(priceCents),
  })
}

export const newActiveList = (): ActiveList => ({ ...EMPTY_LIST, tripId: doc(storesRef).id })

export const archiveTripTiming = async (
  transaction: Transaction,
  storeRef: DocumentReference,
  list: ActiveList,
): Promise<void> => {
  const timing = getTripTiming(list)
  if (!timing) return
  const ref = doc(storeRef, 'shoppingTrips', getTripId(list))
  if ((await transaction.get(ref)).exists()) return
  transaction.set(ref, { ...timing, durationMs: timing.finishedAt - timing.startedAt })
}

export const saveTripTiming = async (storeId: string, tripId: string): Promise<void> => {
  const { listRef, storeRef } = getStoreRefs(storeId)
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(listRef)
    if (!snapshot.exists()) return
    const list = activeListSchema.parse(snapshot.data())
    if (getTripId(list) === tripId) await archiveTripTiming(transaction, storeRef, list)
  })
}

export const resetList = async (storeId: string): Promise<void> => {
  const { listRef, storeRef } = getStoreRefs(storeId)
  const nextList = newActiveList()
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(listRef)
    if (!snapshot.exists()) throw new Error('Store setup is incomplete. Create the active list first.')
    await archiveTripTiming(transaction, storeRef, activeListSchema.parse(snapshot.data()))
    transaction.set(listRef, nextList)
  })
}

// Every store-layout write must go through this check and then save `revision + 1` in the same
// transaction. The security rules only require the revision to rise by one; they don't require
// layout writes to bump it, so this convention is what stops silent overwrites (see ADR 003).
const checkRevision = async (
  transaction: Transaction,
  orderRef: DocumentReference,
  expectedRevision: number,
): Promise<number> => {
  const order = await transaction.get(orderRef)
  const revision = order.exists() ? orderingSchema.parse(order.data()).revision : 0
  if (revision !== expectedRevision) throw new StaleRevisionError()
  return revision
}

export const saveSection = async (
  storeId: string,
  name: string,
  sections: Section[],
  expectedRevision: number,
  existing?: Section,
): Promise<string> => {
  const cleanName = nameSchema.parse(name)
  const { storeRef, sectionsRef, orderRef } = getStoreRefs(storeId)
  const ref = existing ? doc(sectionsRef, existing.id) : doc(sectionsRef)
  await runTransaction(db, async (transaction) => {
    const revision = await checkRevision(transaction, orderRef, expectedRevision)
    const current = existing ? await transaction.get(ref) : null
    if (existing && !current?.exists()) throw new Error('This section no longer exists.')
    // A new section also bumps the store's section count, which the rules check on store deletion.
    const store = existing ? null : await transaction.get(storeRef)
    if (store && !store.exists()) throw new Error('This store no longer exists.')
    const stored = current?.exists() ? sectionSchema.parse(current.data()) : null
    const sortOrder = stored?.sortOrder ?? Math.max(-1, ...sections.map((section) => section.sortOrder)) + 1
    transaction.set(ref, {
      ...sectionSchema.parse({ name: cleanName, sortOrder, itemCount: stored?.itemCount ?? 0 }),
      updatedAt: serverTimestamp(),
    })
    if (store) {
      transaction.update(storeRef, {
        sectionCount: storeSchema.parse(store.data()).sectionCount + 1,
        lastSectionId: ref.id,
      })
    }
    transaction.set(orderRef, { revision: revision + 1 })
  })
  return ref.id
}

export const saveCatalogItem = async (
  storeId: string,
  name: string,
  sectionId: string,
  catalog: CatalogItem[],
  expectedRevision: number,
  existing?: CatalogItem,
  newPriceCents?: number,
): Promise<string> => {
  const { sectionsRef, catalogRef, orderRef } = getStoreRefs(storeId)
  const ref = existing ? doc(catalogRef, existing.id) : doc(catalogRef)
  await runTransaction(db, async (transaction) => {
    const revision = await checkRevision(transaction, orderRef, expectedRevision)
    const current = existing ? await transaction.get(ref) : null
    if (existing && !current?.exists()) throw new Error('This item no longer exists.')
    const stored = current?.exists() ? catalogItemSchema.parse(current.data()) : null
    const section = await transaction.get(doc(sectionsRef, sectionId))
    if (!section.exists()) throw new Error('Choose an existing store section.')
    const oldSectionRef = stored && stored.sectionId !== sectionId ? doc(sectionsRef, stored.sectionId) : null
    const oldSection = oldSectionRef ? await transaction.get(oldSectionRef) : null
    const sortOrder =
      stored?.sectionId === sectionId
        ? stored.sortOrder
        : Math.max(
            -1,
            ...catalog.filter((item) => item.sectionId === sectionId).map((item) => item.sortOrder),
          ) + 1
    // Renames and moves keep the item's usual amount and price; a new item may start with a price.
    const usualAmount =
      stored?.quantity !== undefined && stored.unit !== undefined
        ? { quantity: stored.quantity, unit: stored.unit }
        : {}
    const priceCents = stored ? stored.priceCents : newPriceCents
    const price = priceCents === undefined ? {} : { priceCents }
    const item = catalogItemSchema.parse({ name, sectionId, sortOrder, ...usualAmount, ...price })
    if (!stored || stored.sectionId !== sectionId) {
      transaction.update(section.ref, {
        itemCount: sectionSchema.parse(section.data()).itemCount + 1,
        lastItemId: ref.id,
      })
      if (oldSectionRef && oldSection?.exists()) {
        transaction.update(oldSectionRef, {
          itemCount: sectionSchema.parse(oldSection.data()).itemCount - 1,
          lastItemId: ref.id,
        })
      }
    }
    transaction.set(ref, { ...item, updatedAt: serverTimestamp() })
    transaction.set(orderRef, { revision: revision + 1 })
  })
  return ref.id
}

export const reorder = async (
  storeId: string,
  kind: 'sections' | 'catalog',
  orderedIds: string[],
  expectedRevision: number,
): Promise<void> => {
  const { sectionsRef, catalogRef, orderRef } = getStoreRefs(storeId)
  await runTransaction(db, async (transaction) => {
    const revision = await checkRevision(transaction, orderRef, expectedRevision)
    const refs = orderedIds.map((id) => doc(kind === 'sections' ? sectionsRef : catalogRef, id))
    const rows = await Promise.all(refs.map((ref) => transaction.get(ref)))
    if (rows.some((row) => !row.exists()))
      throw new Error('An item changed. Reload the store layout and try again.')
    refs.forEach((ref, index) => transaction.update(ref, { sortOrder: index, updatedAt: serverTimestamp() }))
    transaction.set(orderRef, { revision: revision + 1 })
  })
}

export const removeEmptySection = async (
  storeId: string,
  section: Section,
  expectedRevision: number,
): Promise<void> => {
  const { storeRef, sectionsRef, orderRef } = getStoreRefs(storeId)
  await runTransaction(db, async (transaction) => {
    const revision = await checkRevision(transaction, orderRef, expectedRevision)
    const current = await transaction.get(doc(sectionsRef, section.id))
    if (!current.exists()) throw new Error('This section was already removed.')
    if (sectionSchema.parse(current.data()).itemCount !== 0) {
      throw new Error('Move the items in this section to another section before removing it.')
    }
    const store = await transaction.get(storeRef)
    if (!store.exists()) throw new Error('This store no longer exists.')
    const storedStore = storeSchema.parse(store.data())
    if (storedStore.sectionCount === 0)
      throw new Error('The store section count is inconsistent. Please retry.')
    transaction.delete(current.ref)
    transaction.update(storeRef, { sectionCount: storedStore.sectionCount - 1, lastSectionId: section.id })
    transaction.set(orderRef, { revision: revision + 1 })
  })
}

export const deleteCatalogItem = async (
  storeId: string,
  itemId: string,
  expectedRevision: number,
): Promise<void> => {
  const { sectionsRef, catalogRef, listRef, orderRef } = getStoreRefs(storeId)
  await runTransaction(db, async (transaction) => {
    const revision = await checkRevision(transaction, orderRef, expectedRevision)
    const current = await transaction.get(doc(catalogRef, itemId))
    const list = await transaction.get(listRef)
    if (!current.exists()) throw new Error('This item was already deleted.')
    if (!list.exists()) throw new Error('Store setup is incomplete. Create the active list first.')
    const item = catalogItemSchema.parse(current.data())
    const section = await transaction.get(doc(sectionsRef, item.sectionId))
    if (!section.exists()) throw new Error("This item's store section no longer exists.")
    const storedSection = sectionSchema.parse(section.data())
    if (storedSection.itemCount === 0)
      throw new Error('The store section count is inconsistent. Please retry.')
    const activeList = activeListSchema.parse(list.data())
    transaction.delete(current.ref)
    transaction.update(section.ref, { itemCount: storedSection.itemCount - 1, lastItemId: itemId })
    // Include removal even when unselected, so a concurrent selection cannot leave an orphan.
    const [field, value, ...fields] = listWrite(activeList, itemId, undefined)
    transaction.update(listRef, field, value, ...fields)
    transaction.set(orderRef, { revision: revision + 1 })
  })
}

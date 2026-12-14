import { readFile } from 'node:fs/promises'

import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import type { RulesTestContext, RulesTestEnvironment } from '@firebase/rules-unit-testing'
import {
  arrayUnion,
  collection,
  disableNetwork,
  doc,
  enableNetwork,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  FieldPath,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore'
import type { Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { changeSelection, EMPTY_LIST, StaleRevisionError } from '../client/src/lib/groceries'
import { getTripId, getTripTiming } from '../client/src/lib/tripTiming'
import { activeListSchema } from '../client/src/schemas/models'

let env: RulesTestEnvironment
let one: Firestore
let two: Firestore
let services: typeof import('../client/src/services/groceries')
let storeServices: typeof import('../client/src/services/stores')
let errorLog: typeof import('../client/src/services/errorLog')
const householdPath = 'households/home'
const storeId = 'trader-joes'
const path = `${householdPath}/stores/${storeId}`
const otherPath = `${householdPath}/stores/target`
const activePath = `${path}/shoppingLists/active`
const tripsPath = `${path}/shoppingTrips`
const readList = async () => activeListSchema.parse((await getDoc(doc(one, activePath))).data())

const checkOnSecondDevice = (itemId: string, tripId: string, at: number) =>
  updateDoc(doc(two, activePath), {
    [`items.${itemId}.completed`]: true,
    changedItemId: itemId,
    writeTripId: tripId,
    tripEvents: arrayUnion({ id: doc(collection(two, tripsPath)).id, before: false, after: true, at }),
  })

// rules-unit-testing returns the compat Firestore type. Modular SDK functions
// unwrap compat instances at runtime, so only the static type needs adapting.
const asModular = (db: ReturnType<RulesTestContext['firestore']>): Firestore => db as unknown as Firestore

vi.mock('../client/src/lib/firebase', () => ({ auth: null, db: one, householdId: 'home' }))

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-fearless-buyer-tests',
    firestore: { rules: await readFile('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  })
  one = asModular(env.authenticatedContext('buyer-one').firestore())
  two = asModular(env.authenticatedContext('buyer-two').firestore())
  services = await import('../client/src/services/groceries')
  storeServices = await import('../client/src/services/stores')
  errorLog = await import('../client/src/services/errorLog')
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    const batch = writeBatch(db)
    batch.set(doc(db, householdPath), { memberUids: ['buyer-one', 'buyer-two'] })
    batch.set(doc(db, path), { name: "Trader Joe's", sortOrder: 0, sectionCount: 2 })
    batch.set(doc(db, `${path}/sections/produce`), { name: 'Produce', sortOrder: 0, itemCount: 2 })
    batch.set(doc(db, `${path}/sections/frozen`), { name: 'Frozen', sortOrder: 1, itemCount: 0 })
    batch.set(doc(db, `${path}/catalog/lemons`), { name: 'Lemons', sectionId: 'produce', sortOrder: 0 })
    batch.set(doc(db, `${path}/catalog/apples`), { name: 'Apples', sectionId: 'produce', sortOrder: 1 })
    batch.set(doc(db, `${path}/shoppingLists/active`), { items: {} })
    batch.set(doc(db, `${path}/metadata/ordering`), { revision: 0 })
    batch.set(doc(db, otherPath), { name: 'Target', sortOrder: 1, sectionCount: 1 })
    batch.set(doc(db, `${otherPath}/sections/home`), { name: 'Home', sortOrder: 0, itemCount: 0 })
    batch.set(doc(db, `${otherPath}/shoppingLists/active`), { items: {} })
    batch.set(doc(db, `${otherPath}/metadata/ordering`), { revision: 0 })
    await batch.commit()
  })
})

afterAll(async () => {
  await env?.cleanup()
})

describe('household access', () => {
  it('allows both approved members and denies signed-out and unrelated accounts', async () => {
    await assertSucceeds(getDocs(collection(one, `${path}/catalog`)))
    await assertSucceeds(getDocs(collection(two, `${path}/catalog`)))
    for (const db of [
      env.unauthenticatedContext().firestore(),
      env.authenticatedContext('outsider').firestore(),
    ]) {
      await assertFails(getDoc(doc(db, householdPath)))
      await assertFails(getDocs(collection(db, `${householdPath}/stores`)))
      await assertFails(getDocs(collection(db, `${path}/catalog`)))
      await assertFails(setDoc(doc(db, `${path}/shoppingLists/active`), { items: {} }))
    }
  })
  it('denies membership changes, uncoordinated catalog deletion, and unrecognized paths', async () => {
    await assertFails(updateDoc(doc(one, householdPath), { memberUids: ['buyer-one', 'outsider'] }))
    await assertFails(deleteDoc(doc(one, `${path}/catalog/lemons`)))
    await assertFails(setDoc(doc(one, `${path}/other/doc`), { value: 1 }))
    await assertFails(setDoc(doc(one, `${householdPath}/other/doc`), { value: 1 }))
  })
})

describe('active-list validation', () => {
  it('accepts the service list writes for selecting, checking off and removing', async () => {
    const list = doc(one, `${path}/shoppingLists/active`)
    await services.updateSelection(storeId, EMPTY_LIST, 'lemons', { type: 'select' })
    const selected = { items: { lemons: { quantity: 1, completed: false } } }
    await services.updateSelection(storeId, selected, 'lemons', { type: 'complete', completed: true })
    expect((await getDoc(list)).data()?.items).toEqual({ lemons: { quantity: 1, completed: true } })
    await services.updateSelection(storeId, await readList(), 'lemons', { type: 'remove' })
    expect((await getDoc(list)).data()?.items).toEqual({})
  })
  it('accepts selection, quantity, completion, removal and an atomic empty reset', async () => {
    const list = doc(one, `${path}/shoppingLists/active`)
    await assertSucceeds(
      setDoc(list, { items: { lemons: { quantity: 1, completed: false } }, changedItemId: 'lemons' }),
    )
    await assertSucceeds(updateDoc(list, { 'items.lemons.quantity': 3 }))
    await assertSucceeds(updateDoc(list, { 'items.lemons.completed': true }))
    await assertSucceeds(
      updateDoc(list, { 'items.apples': { quantity: 1, completed: false }, changedItemId: 'apples' }),
    )
    await assertSucceeds(
      setDoc(list, { items: { apples: { quantity: 1, completed: false } }, changedItemId: 'lemons' }),
    )
    await assertSucceeds(setDoc(list, { items: {} }))
  })
  it.each([0, -1, 1.5, '2'])('denies invalid quantities %s', async (quantity) => {
    await assertFails(
      setDoc(doc(one, `${path}/shoppingLists/active`), {
        items: { lemons: { quantity, completed: false } },
        changedItemId: 'lemons',
      }),
    )
  })
  it('accepts a weighed selection from the service and denies unknown units', async () => {
    const list = doc(one, `${path}/shoppingLists/active`)
    await services.updateSelection(storeId, EMPTY_LIST, 'lemons', {
      type: 'select',
      amount: { quantity: 2, unit: 'lb' },
    })
    expect((await getDoc(list)).data()?.items).toEqual({
      lemons: { quantity: 2, unit: 'lb', completed: false },
    })
    await assertFails(
      updateDoc(list, {
        'items.apples': { quantity: 1, unit: 'kg', completed: false },
        changedItemId: 'apples',
      }),
    )
  })
  it('denies unknown products, extra fields, and invalid completion types', async () => {
    const list = doc(one, `${path}/shoppingLists/active`)
    await assertFails(
      setDoc(list, { items: { missing: { quantity: 1, completed: false } }, changedItemId: 'missing' }),
    )
    await assertFails(
      setDoc(list, { items: { lemons: { quantity: 1, completed: 'yes' } }, changedItemId: 'lemons' }),
    )
    await assertFails(
      setDoc(list, {
        items: { lemons: { quantity: 1, completed: false, secret: 1 } },
        changedItemId: 'lemons',
      }),
    )
    await assertFails(setDoc(list, { items: {}, owner: 'outsider' }))
    await assertFails(
      setDoc(list, {
        items: { lemons: { quantity: 1, completed: false }, apples: { quantity: 1, completed: false } },
        changedItemId: 'lemons',
      }),
    )
  })
})

describe('catalog and section integrity', () => {
  it('deletes an unselected grocery through the actual service and preserves unrelated data', async () => {
    await services.deleteCatalogItem(storeId, 'lemons', 0)

    expect((await getDoc(doc(one, `${path}/catalog/lemons`))).exists()).toBe(false)
    expect((await getDoc(doc(one, `${path}/catalog/apples`))).exists()).toBe(true)
    expect((await getDoc(doc(one, `${path}/sections/produce`))).data()?.itemCount).toBe(1)
    expect((await getDoc(doc(one, `${path}/metadata/ordering`))).data()?.revision).toBe(1)
    expect((await getDoc(doc(one, `${path}/shoppingLists/active`))).data()?.items).toEqual({})
  })
  it("atomically removes a selected grocery and preserves the other member's list edit", async () => {
    await services.updateSelection(storeId, EMPTY_LIST, 'lemons', { type: 'select' })
    await services.updateSelection(storeId, EMPTY_LIST, 'apples', { type: 'select' })
    const list = doc(two, `${path}/shoppingLists/active`)
    await Promise.all([
      services.deleteCatalogItem(storeId, 'lemons', 0),
      checkOnSecondDevice('apples', 'legacy', 1000),
    ])

    expect((await getDoc(doc(two, `${path}/catalog/lemons`))).exists()).toBe(false)
    expect((await getDoc(list)).data()?.items).toEqual({ apples: { quantity: 1, completed: true } })
    expect((await getDoc(doc(two, `${path}/sections/produce`))).data()?.itemCount).toBe(1)
  })
  it('serializes deletion against selection without leaving an orphaned list entry', async () => {
    const results = await Promise.allSettled([
      services.deleteCatalogItem(storeId, 'lemons', 0),
      services.updateSelection(storeId, EMPTY_LIST, 'lemons', { type: 'select' }),
    ])

    expect(results[0].status).toBe('fulfilled')
    expect((await getDoc(doc(one, `${path}/catalog/lemons`))).exists()).toBe(false)
    expect((await getDoc(doc(one, `${path}/shoppingLists/active`))).data()?.items).toEqual({})
    expect((await getDoc(doc(one, `${path}/sections/produce`))).data()?.itemCount).toBe(1)
  })
  it('rejects a stale deletion without altering the catalog or section count', async () => {
    await updateDoc(doc(two, `${path}/metadata/ordering`), { revision: 1 })
    await expect(services.deleteCatalogItem(storeId, 'lemons', 0)).rejects.toBeInstanceOf(StaleRevisionError)

    expect((await getDoc(doc(one, `${path}/catalog/lemons`))).exists()).toBe(true)
    expect((await getDoc(doc(one, `${path}/sections/produce`))).data()?.itemCount).toBe(2)
  })
  it('rejects a stale reorder without changing the saved order', async () => {
    await updateDoc(doc(two, `${path}/metadata/ordering`), { revision: 1 })
    await expect(services.reorder(storeId, 'catalog', ['apples', 'lemons'], 0)).rejects.toBeInstanceOf(
      StaleRevisionError,
    )

    expect((await getDoc(doc(one, `${path}/catalog/lemons`))).data()?.sortOrder).toBe(0)
    expect((await getDoc(doc(one, `${path}/metadata/ordering`))).data()?.revision).toBe(1)
  })
  it('denies deletion that leaves a selected item orphaned', async () => {
    await services.updateSelection(storeId, EMPTY_LIST, 'lemons', { type: 'select' })
    const batch = writeBatch(one)
    batch.delete(doc(one, `${path}/catalog/lemons`))
    batch.update(doc(one, `${path}/sections/produce`), { itemCount: 1, lastItemId: 'lemons' })

    await assertFails(batch.commit())
    expect((await getDoc(doc(one, `${path}/catalog/lemons`))).exists()).toBe(true)
  })
  it('denies a fully coordinated deletion by an unrelated account', async () => {
    const db = env.authenticatedContext('outsider').firestore()
    const batch = writeBatch(db)
    batch.delete(doc(db, `${path}/catalog/lemons`))
    batch.update(doc(db, `${path}/sections/produce`), { itemCount: 1, lastItemId: 'lemons' })
    batch.update(doc(db, `${path}/shoppingLists/active`), {
      'items.lemons': deleteField(),
      changedItemId: 'lemons',
    })
    await assertFails(batch.commit())
  })
  it('appends products only with an atomic section reference-count update', async () => {
    const batch = writeBatch(one)
    batch.set(doc(one, `${path}/catalog/pears`), { name: 'Pears', sectionId: 'produce', sortOrder: 2 })
    batch.update(doc(one, `${path}/sections/produce`), { itemCount: 3, lastItemId: 'pears' })
    await assertSucceeds(batch.commit())
    const deleteSection = (sectionId: string) => {
      const removal = writeBatch(one)
      removal.delete(doc(one, `${path}/sections/${sectionId}`))
      removal.update(doc(one, path), { sectionCount: 1, lastSectionId: sectionId })
      return removal.commit()
    }
    await assertFails(deleteSection('produce'))
    await assertSucceeds(deleteSection('frozen'))
  })
  it('moves products between sections while updating both counts', async () => {
    const batch = writeBatch(one)
    batch.update(doc(one, `${path}/catalog/lemons`), { sectionId: 'frozen', sortOrder: 0 })
    batch.update(doc(one, `${path}/sections/produce`), { itemCount: 1, lastItemId: 'lemons' })
    batch.update(doc(one, `${path}/sections/frozen`), { itemCount: 1, lastItemId: 'lemons' })
    await assertSucceeds(batch.commit())
    expect((await getDoc(doc(one, `${path}/sections/produce`))).data()?.itemCount).toBe(1)
  })
  it('saves and clears a usual amount, and keeps it through a rename', async () => {
    const lemons = doc(one, `${path}/catalog/lemons`)
    await services.saveUsualAmount(storeId, 'lemons', { quantity: 3, unit: 'oz' })
    expect((await getDoc(lemons)).data()).toMatchObject({ quantity: 3, unit: 'oz' })
    expect((await getDoc(doc(one, `${path}/metadata/ordering`))).data()?.revision).toBe(0)
    const item = {
      id: 'lemons',
      name: 'Lemons',
      sectionId: 'produce',
      sortOrder: 0,
      quantity: 3,
      unit: 'oz' as const,
    }
    await services.saveCatalogItem(storeId, 'Meyer lemons', 'produce', [item], 0, item)
    expect((await getDoc(lemons)).data()).toMatchObject({ name: 'Meyer lemons', quantity: 3, unit: 'oz' })
    await services.saveUsualAmount(storeId, 'lemons', { quantity: 1, unit: 'count' })
    const cleared = (await getDoc(lemons)).data()
    expect(cleared).not.toHaveProperty('quantity')
    expect(cleared).not.toHaveProperty('unit')
  })
  it('saves a price on a new item, edits and keeps it through a rename, then clears it', async () => {
    const catalog = [{ id: 'lemons', name: 'Lemons', sectionId: 'produce', sortOrder: 0 }]
    const id = await services.saveCatalogItem(storeId, 'Limes', 'produce', catalog, 0, undefined, 129)
    const limes = doc(one, `${path}/catalog/${id}`)
    expect((await getDoc(limes)).data()).toMatchObject({ name: 'Limes', priceCents: 129 })
    await services.savePrice(storeId, id, 0)
    expect((await getDoc(limes)).data()?.priceCents).toBe(0)
    await services.savePrice(storeId, id, 99)
    expect((await getDoc(doc(one, `${path}/metadata/ordering`))).data()?.revision).toBe(1)
    const item = { id, name: 'Limes', sectionId: 'produce', sortOrder: 1, priceCents: 99 }
    await services.saveCatalogItem(storeId, 'Key limes', 'produce', [...catalog, item], 1, item)
    expect((await getDoc(limes)).data()).toMatchObject({ name: 'Key limes', priceCents: 99 })
    await services.savePrice(storeId, id, undefined)
    expect((await getDoc(limes)).data()).not.toHaveProperty('priceCents')
  })
  it.each([-1, 1.5, '3.99', 1_000_000])('denies an invalid price %o', async (priceCents) => {
    await assertFails(updateDoc(doc(one, `${path}/catalog/lemons`), { priceCents }))
  })
  it.each([
    { quantity: 2 },
    { unit: 'lb' },
    { quantity: 1.5, unit: 'lb' },
    { quantity: 0, unit: 'lb' },
    { quantity: 2, unit: 'kg' },
  ])('denies an invalid usual amount %o', async (amount) => {
    await assertFails(updateDoc(doc(one, `${path}/catalog/lemons`), amount))
  })
  it('denies missing sections, forged counts, empty names and invalid order', async () => {
    await assertFails(
      setDoc(doc(one, `${path}/catalog/new`), { name: 'New', sectionId: 'missing', sortOrder: 0 }),
    )
    await assertFails(updateDoc(doc(one, `${path}/sections/produce`), { itemCount: 0, lastItemId: 'lemons' }))
    await assertFails(updateDoc(doc(one, `${path}/catalog/lemons`), { name: '   ' }))
    await assertFails(updateDoc(doc(one, `${path}/catalog/lemons`), { sortOrder: -1 }))
  })
})

describe('stores', () => {
  it('creates, renames, and deletes an empty store through the services', async () => {
    const id = await storeServices.createStore('Costco', [])
    const created = `${householdPath}/stores/${id}`
    expect((await getDoc(doc(one, created))).data()).toMatchObject({ name: 'Costco', sectionCount: 0 })
    expect((await getDoc(doc(one, `${created}/shoppingLists/active`))).data()).toEqual({
      items: {},
      tripId: expect.any(String),
    })
    expect((await getDoc(doc(one, `${created}/metadata/ordering`))).data()).toEqual({ revision: 0 })

    const store = { id, name: 'Costco', sortOrder: 0, sectionCount: 0 }
    await storeServices.renameStore(store, 'Costco Business')
    expect((await getDoc(doc(one, created))).data()?.name).toBe('Costco Business')

    await storeServices.deleteEmptyStore(store, [store, { ...store, id: storeId }])
    for (const suffix of ['', '/shoppingLists/active', '/metadata/ordering'])
      expect((await getDoc(doc(one, `${created}${suffix}`))).exists()).toBe(false)
  })
  it('denies a store without its list and ordering, a forged count, and deleting a store with sections', async () => {
    await assertFails(
      setDoc(doc(one, `${householdPath}/stores/bare`), { name: 'Bare', sortOrder: 2, sectionCount: 0 }),
    )
    await assertFails(setDoc(doc(one, `${householdPath}/stores/orphan/shoppingLists/active`), { items: {} }))
    await assertFails(updateDoc(doc(one, path), { sectionCount: 0, lastSectionId: 'produce' }))
    await assertFails(updateDoc(doc(one, path), { name: '  ' }))

    const batch = writeBatch(one)
    batch.delete(doc(one, path))
    batch.delete(doc(one, `${path}/shoppingLists/active`))
    batch.delete(doc(one, `${path}/metadata/ordering`))
    await assertFails(batch.commit())
    await assertFails(deleteDoc(doc(one, `${path}/shoppingLists/active`)))
    await expect(
      storeServices.deleteEmptyStore({ id: storeId, name: "Trader Joe's", sortOrder: 0, sectionCount: 2 }, [
        { id: 'target', name: 'Target', sortOrder: 1, sectionCount: 1 },
        { id: storeId, name: "Trader Joe's", sortOrder: 0, sectionCount: 2 },
      ]),
    ).rejects.toThrow("Remove this store's sections")
  })
  it("keeps the store's section count in step with section creates and deletes", async () => {
    const sectionId = await services.saveSection(storeId, 'Bakery', [], 0)
    expect((await getDoc(doc(one, path))).data()).toMatchObject({ sectionCount: 3, lastSectionId: sectionId })

    await services.removeEmptySection(
      storeId,
      { id: sectionId, name: 'Bakery', sortOrder: 2, itemCount: 0 },
      1,
    )
    expect((await getDoc(doc(one, path))).data()?.sectionCount).toBe(2)

    await assertFails(
      setDoc(doc(one, `${path}/sections/sneaky`), { name: 'Sneaky', sortOrder: 3, itemCount: 0 }),
    )
    await assertFails(deleteDoc(doc(one, `${path}/sections/frozen`)))
  })
  it("keeps each store's catalog and list separate", async () => {
    await assertFails(
      setDoc(doc(one, `${otherPath}/shoppingLists/active`), {
        items: { lemons: { quantity: 1, completed: false } },
        changedItemId: 'lemons',
      }),
    )
    const batch = writeBatch(one)
    batch.set(doc(one, `${otherPath}/catalog/pears`), { name: 'Pears', sectionId: 'produce', sortOrder: 0 })
    batch.update(doc(one, `${path}/sections/produce`), { itemCount: 3, lastItemId: 'pears' })
    await assertFails(batch.commit())

    await services.updateSelection(storeId, EMPTY_LIST, 'lemons', { type: 'select' })
    expect((await getDoc(doc(one, `${otherPath}/shoppingLists/active`))).data()?.items).toEqual({})
  })
  it.each([
    ['sections', 'old'],
    ['catalog', 'old'],
    ['shoppingLists', 'active'],
    ['metadata', 'ordering'],
  ])('denies reads and writes to legacy %s documents', async (collectionName, documentId) => {
    const legacyPath = `${householdPath}/${collectionName}/${documentId}`
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), legacyPath), {
        name: 'Old',
        sectionId: 'x',
        sortOrder: 0,
      })
    })
    await assertFails(getDoc(doc(one, legacyPath)))
    await assertFails(getDocs(collection(one, `${householdPath}/${collectionName}`)))
    await assertFails(updateDoc(doc(one, legacyPath), { name: 'New' }))
    await assertFails(deleteDoc(doc(one, legacyPath)))
    await assertFails(setDoc(doc(one, `${householdPath}/${collectionName}/new`), { name: 'New' }))
    const outsider = env.authenticatedContext('outsider').firestore()
    await assertFails(getDoc(doc(outsider, legacyPath)))
  })
})

describe('two-session synchronization', () => {
  const mutate = async (db: Firestore, id: string, action: Parameters<typeof changeSelection>[2]) => {
    const ref = doc(db, `${path}/shoppingLists/active`)
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref)
      const updated = changeSelection(activeListSchema.parse(snapshot.data()), id, action)
      transaction.update(
        ref,
        new FieldPath('items', id),
        updated.items[id] ?? deleteField(),
        'changedItemId',
        id,
      )
    })
  }
  it('preserves independent simultaneous edits and deduplicates selection', async () => {
    await Promise.all([mutate(one, 'lemons', { type: 'select' }), mutate(two, 'apples', { type: 'select' })])
    await Promise.all([
      mutate(one, 'lemons', { type: 'quantity', quantity: 3 }),
      mutate(two, 'apples', { type: 'complete', completed: true }),
    ])
    await Promise.all([mutate(one, 'lemons', { type: 'select' }), mutate(two, 'lemons', { type: 'select' })])
    expect((await getDoc(doc(one, `${path}/shoppingLists/active`))).data()).toEqual({
      items: { lemons: { quantity: 3, completed: false }, apples: { quantity: 1, completed: true } },
      changedItemId: 'lemons',
    })
  })
  it('notifies the other session of a confirmed update', async () => {
    const received = new Promise<void>((resolve, reject) => {
      const unsubscribe = onSnapshot(
        doc(two, `${path}/shoppingLists/active`),
        (snapshot) => {
          if (snapshot.data()?.items?.lemons && !snapshot.metadata.fromCache) {
            unsubscribe()
            resolve()
          }
        },
        reject,
      )
    })
    await mutate(one, 'lemons', { type: 'select' })
    await received
  })
  it('serializes reset against concurrent edits without leaving a partial list', async () => {
    await mutate(one, 'lemons', { type: 'select' })
    const ref = doc(two, `${path}/shoppingLists/active`)
    const results = await Promise.allSettled([
      runTransaction(two, async (transaction) => {
        await transaction.get(ref)
        transaction.set(ref, { items: {} })
      }),
      mutate(one, 'lemons', { type: 'quantity', quantity: 4 }),
    ])
    expect(results[0].status).toBe('fulfilled')
    expect((await getDoc(ref)).data()).toEqual({ items: {} })
  })
})

describe('shopping trip timings', () => {
  const checkLemonsAt = (list: Awaited<ReturnType<typeof readList>>, at: number) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(at)
    try {
      return services.updateSelection(storeId, list, 'lemons', { type: 'complete', completed: true })
    } finally {
      clock.mockRestore()
    }
  }

  it('reconciles two shoppers into one immutable timing record and keeps it after New list', async () => {
    await services.updateSelection(storeId, await readList(), 'lemons', { type: 'select' })
    await services.updateSelection(storeId, await readList(), 'apples', { type: 'select' })
    const ref = doc(one, activePath)
    const list = await readList()

    await disableNetwork(one)
    try {
      const locallyChecked = new Promise<void>((resolve, reject) => {
        const unsubscribe = onSnapshot(
          ref,
          (snapshot) => {
            if (snapshot.metadata.hasPendingWrites) {
              unsubscribe()
              try {
                const pending = activeListSchema.parse(snapshot.data())
                expect(pending.items.lemons.completed).toBe(true)
                expect(getTripTiming(pending)).toBeNull()
                resolve()
              } catch (error) {
                reject(error)
              }
            }
          },
          reject,
        )
      })
      const offlineCheck = checkLemonsAt(list, 1_000)
      await locallyChecked
      await checkOnSecondDevice('apples', getTripId(list), 19_000)
      await enableNetwork(one)
      await offlineCheck
    } finally {
      await enableNetwork(one)
    }

    expect(getTripTiming(await readList())).toEqual({ startedAt: 1_000, finishedAt: 19_000 })
    await Promise.all([
      services.saveTripTiming(storeId, 'legacy'),
      services.saveTripTiming(storeId, 'legacy'),
    ])
    await services.updateSelection(storeId, await readList(), 'lemons', {
      type: 'complete',
      completed: false,
    })
    await checkLemonsAt(await readList(), 25_000)
    await services.resetList(storeId)
    expect(getTripTiming(await readList())).toBeNull()
    const history = await getDocs(collection(two, tripsPath))
    expect(history.docs.map((snapshot) => snapshot.data())).toEqual([
      { startedAt: 1_000, finishedAt: 19_000, durationMs: 18_000 },
    ])
    await assertFails(updateDoc(history.docs[0].ref, { durationMs: 10 }))
    await assertFails(getDocs(collection(env.authenticatedContext('outsider').firestore(), tripsPath)))
  })

  it('discards unfinished timing on reset and rejects a queued checkmark from the previous list', async () => {
    await services.resetList(storeId)
    await services.updateSelection(storeId, await readList(), 'lemons', { type: 'select' })
    await services.updateSelection(storeId, await readList(), 'apples', { type: 'select' })
    const list = await readList()
    await checkOnSecondDevice('apples', getTripId(list), 2_000)
    const beforeReset = await readList()

    await disableNetwork(one)
    try {
      const queued = assertFails(checkLemonsAt(beforeReset, 3_000))
      const newList = { items: {}, tripId: doc(collection(two, tripsPath)).id }
      await setDoc(doc(two, activePath), newList)
      await enableNetwork(one)
      await queued
      expect(await readList()).toEqual(newList)
    } finally {
      await enableNetwork(one)
    }
    expect((await getDocs(collection(two, tripsPath))).empty).toBe(true)
  })

  it('archives a finish during New list even if the list view has not saved it yet', async () => {
    await services.updateSelection(storeId, await readList(), 'lemons', { type: 'select' })
    await checkLemonsAt(await readList(), 7_000)
    await services.resetList(storeId)
    expect((await getDoc(doc(two, tripsPath, 'legacy'))).data()).toEqual({
      startedAt: 7_000,
      finishedAt: 7_000,
      durationMs: 0,
    })
  })

  it('keeps finished timing when the store and its active list are deleted', async () => {
    const id = await storeServices.createStore('Costco', [])
    const section = { id: await services.saveSection(id, 'Produce', [], 0), name: 'Produce', sortOrder: 0 }
    const itemId = await services.saveCatalogItem(id, 'Pears', section.id, [], 1)
    const readStoreList = async () =>
      activeListSchema.parse((await getDoc(services.getStoreRefs(id).listRef)).data())
    await services.updateSelection(id, await readStoreList(), itemId, { type: 'select' })
    await services.updateSelection(id, await readStoreList(), itemId, { type: 'complete', completed: true })
    await services.deleteCatalogItem(id, itemId, 2)
    await services.removeEmptySection(id, { ...section, itemCount: 0 }, 3)
    const store = { id, name: 'Costco', sectionCount: 0, sortOrder: 0 }
    await storeServices.deleteEmptyStore(store, [
      store,
      { id: storeId, name: "Trader Joe's", sectionCount: 2, sortOrder: 1 },
    ])
    const history = await getDocs(collection(two, householdPath, 'stores', id, 'shoppingTrips'))
    expect(history.docs.map((snapshot) => snapshot.data().durationMs)).toEqual([0])
  })
})

describe('client error log', () => {
  const report = { context: 'Save failed', message: 'Error: boom', stack: '', userAgent: 'test' }
  const errorsPath = `${householdPath}/errors`

  it('accepts a report from the service and hides it from every member', async () => {
    await assertSucceeds(errorLog.writeErrorReport(report, 'buyer-one'))
    const ids: string[] = []
    await env.withSecurityRulesDisabled(async (context) => {
      const saved = await getDocs(collection(context.firestore(), errorsPath))
      saved.forEach((snapshot) => ids.push(snapshot.id))
    })
    expect(ids).toHaveLength(1)
    const id = ids[0]
    await assertFails(getDocs(collection(one, errorsPath)))
    await assertFails(getDoc(doc(one, `${errorsPath}/${id}`)))
    await assertFails(updateDoc(doc(one, `${errorsPath}/${id}`), { message: 'changed' }))
    await assertFails(deleteDoc(doc(one, `${errorsPath}/${id}`)))
  })
  it('denies outsiders, forged authors, client timestamps, oversized text and extra fields', async () => {
    const valid = { ...report, uid: 'buyer-one', createdAt: serverTimestamp() }
    const outsider = asModular(env.authenticatedContext('outsider').firestore())
    await assertFails(setDoc(doc(outsider, `${errorsPath}/a`), { ...valid, uid: 'outsider' }))
    await assertFails(setDoc(doc(one, `${errorsPath}/b`), { ...valid, uid: 'buyer-two' }))
    await assertFails(setDoc(doc(one, `${errorsPath}/c`), { ...valid, createdAt: new Date() }))
    await assertFails(setDoc(doc(one, `${errorsPath}/d`), { ...valid, message: 'x'.repeat(1001) }))
    await assertFails(setDoc(doc(one, `${errorsPath}/e`), { ...valid, context: '' }))
    await assertFails(setDoc(doc(one, `${errorsPath}/f`), { ...valid, email: 'someone@example.com' }))
    await assertSucceeds(setDoc(doc(one, `${errorsPath}/g`), valid))
  })
})

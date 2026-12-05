import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'

import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import type { DocumentReference, Firestore } from 'firebase-admin/firestore'
import { z } from 'zod'

import { nameSchema } from '../client/src/schemas/models'
import { checkHouseholdId, checkTarget, confirm, fail, SetupError, toStoreId } from './adminScript'

// Moves a pre-stores household (sections, catalog, list, and ordering directly under the household)
// into households/{household}/stores/{store}. It runs in two separate steps:
//   1. copy (default): copy everything into the store in one atomic batch, then verify it.
//   2. --delete-legacy: after every phone runs the new version, delete the old documents.
// Document IDs are kept, so list entries and section references stay valid.

const MAX_BATCH_WRITES = 500
const LEGACY_COLLECTIONS = ['sections', 'catalog'] as const
const SEED_PATH = new URL('../data/catalogSeed.json', import.meta.url)
const USAGE = `Usage:
  npm run migrate:stores -- --project <firebase-project-id> [--household home] [--store "Trader Joe's"] [--delete-legacy]`

const parseOptions = () => {
  try {
    return parseArgs({
      options: {
        project: { type: 'string' },
        household: { type: 'string', default: 'home' },
        store: { type: 'string', default: "Trader Joe's" },
        'delete-legacy': { type: 'boolean', default: false },
        // Emulator only: first create a pre-stores household from the seed catalog to migrate.
        rehearse: { type: 'boolean', default: false },
      },
    }).values
  } catch (error) {
    return fail(`${error instanceof Error ? error.message : error}\n${USAGE}`)
  }
}

interface LegacyData {
  sections: FirebaseFirestore.QueryDocumentSnapshot[]
  catalog: FirebaseFirestore.QueryDocumentSnapshot[]
  list: FirebaseFirestore.DocumentSnapshot
  ordering: FirebaseFirestore.DocumentSnapshot
}

const readLegacy = async (household: DocumentReference): Promise<LegacyData> => {
  const [sections, catalog, list, ordering] = await Promise.all([
    household.collection('sections').get(),
    household.collection('catalog').get(),
    household.collection('shoppingLists').doc('active').get(),
    household.collection('metadata').doc('ordering').get(),
  ])
  return { sections: sections.docs, catalog: catalog.docs, list, ordering }
}

const describeLegacy = (legacy: LegacyData): string =>
  `${legacy.sections.length} sections, ${legacy.catalog.length} items, ` +
  `${Object.keys(legacy.list.data()?.items ?? {}).length} list entries, revision ${legacy.ordering.data()?.revision}`

const createLegacyRehearsalData = async (db: Firestore, household: DocumentReference): Promise<void> => {
  const seed = z
    .object({ sections: z.array(z.object({ name: nameSchema, items: z.array(nameSchema) })) })
    .parse(JSON.parse(await readFile(SEED_PATH, 'utf8')))
  const batch = db.batch()
  batch.set(household, { memberUids: ['rehearsal-one', 'rehearsal-two'] })
  let firstItemId = ''
  seed.sections.forEach((section, sectionOrder) => {
    const sectionRef = household.collection('sections').doc()
    batch.set(sectionRef, { name: section.name, sortOrder: sectionOrder, itemCount: section.items.length })
    section.items.forEach((name, itemOrder) => {
      const itemRef = household.collection('catalog').doc()
      firstItemId ||= itemRef.id
      batch.set(itemRef, { name, sectionId: sectionRef.id, sortOrder: itemOrder })
    })
  })
  batch.set(household.collection('shoppingLists').doc('active'), {
    items: { [firstItemId]: { quantity: 1, completed: true } },
  })
  batch.set(household.collection('metadata').doc('ordering'), { revision: 7 })
  await batch.commit()
  console.log('Rehearsal: created a pre-stores household from data/catalogSeed.json.')
}

const copyToStore = async (
  db: Firestore,
  household: DocumentReference,
  store: DocumentReference,
  storeName: string,
  projectId: string,
): Promise<void> => {
  if (!(await store.parent.limit(1).get()).empty)
    fail(`${store.parent.path} already has stores. It looks migrated already. Nothing was changed.`)
  const legacy = await readLegacy(household)
  if (!legacy.list.exists || !legacy.ordering.exists)
    fail('The household has no active list or ordering record to migrate. Nothing was changed.')
  const writeCount = 3 + legacy.sections.length + legacy.catalog.length
  if (writeCount > MAX_BATCH_WRITES)
    fail(`The migration needs ${writeCount} writes; one batch allows ${MAX_BATCH_WRITES}.`)

  console.log(`From:  ${household.path} (${describeLegacy(legacy)})`)
  console.log(`To:    ${store.path} named "${storeName}"`)
  const answer = await confirm('\nType the project ID to copy: ')
  if (answer.trim() !== projectId) fail('Confirmation did not match. Nothing was changed.')

  const batch = db.batch()
  batch.create(store, {
    name: storeName,
    sortOrder: 0,
    sectionCount: legacy.sections.length,
    updatedAt: FieldValue.serverTimestamp(),
  })
  for (const name of LEGACY_COLLECTIONS) {
    for (const snapshot of legacy[name])
      batch.create(store.collection(name).doc(snapshot.id), snapshot.data())
  }
  batch.create(store.collection('shoppingLists').doc('active'), legacy.list.data() ?? { items: {} })
  batch.create(store.collection('metadata').doc('ordering'), legacy.ordering.data() ?? { revision: 0 })
  await batch.commit()

  const copied = await readLegacy(store)
  if (describeLegacy(copied) !== describeLegacy(legacy))
    fail(`The copy doesn't match: ${describeLegacy(copied)}. Check ${store.path} before continuing.`)
  console.log(`\nCopied and verified: ${describeLegacy(copied)}.`)
  console.log(
    'The old documents are untouched. Deploy the new app, update both phones, then run with --delete-legacy.',
  )
}

const deleteLegacy = async (
  db: Firestore,
  household: DocumentReference,
  store: DocumentReference,
  projectId: string,
  shouldConfirm = true,
): Promise<void> => {
  if (!(await store.get()).exists)
    fail(`${store.path} doesn't exist. Run the copy step first. Nothing was changed.`)
  const legacy = await readLegacy(household)
  const refs = [
    ...legacy.sections.map((snapshot) => snapshot.ref),
    ...legacy.catalog.map((snapshot) => snapshot.ref),
    ...[legacy.list, legacy.ordering].filter((snapshot) => snapshot.exists).map((snapshot) => snapshot.ref),
  ]
  if (refs.length === 0) {
    console.log('No old documents left. Nothing to delete.')
    return
  }
  // Only delete what the store already holds, so no catalog row can be lost.
  const copiedItems = await store.collection('catalog').get()
  const copiedIds = new Set(copiedItems.docs.map((snapshot) => snapshot.id))
  const missing = legacy.catalog.filter((snapshot) => !copiedIds.has(snapshot.id))
  if (missing.length > 0)
    fail(`${missing.length} old items aren't in ${store.path} (e.g. ${missing[0].id}). Nothing was deleted.`)
  if (refs.length > MAX_BATCH_WRITES)
    fail(`Deleting needs ${refs.length} writes; one batch allows ${MAX_BATCH_WRITES}.`)

  console.log(`Delete from ${household.path}: ${describeLegacy(legacy)}`)
  if (shouldConfirm) {
    const answer = await confirm('\nType the project ID to delete the old documents: ')
    if (answer.trim() !== projectId) fail('Confirmation did not match. Nothing was deleted.')
  }
  const batch = db.batch()
  refs.forEach((ref) => batch.delete(ref))
  await batch.commit()
  console.log(
    `\nDeleted ${refs.length} old documents. Remove the legacy match from firestore.rules and deploy the rules.`,
  )
}

try {
  const values = parseOptions()
  const projectId = values.project?.trim() || fail(`Missing --project.\n${USAGE}`)
  const householdId = checkHouseholdId(values.household.trim())
  const storeName = nameSchema.parse(values.store)
  const isRehearsal = checkTarget(projectId)
  if (values.rehearse && !isRehearsal) fail('--rehearse only runs against the emulators.')

  const db = getFirestore(initializeApp({ projectId }))
  const household = db.doc(`households/${householdId}`)
  const store = household.collection('stores').doc(toStoreId(storeName))
  console.log(isRehearsal ? '\nREHEARSAL against local emulators.' : '\nPRODUCTION migration.')
  console.log(`Project: ${projectId}`)
  if (values.rehearse) await createLegacyRehearsalData(db, household)
  if (!(await household.get()).exists) fail(`${household.path} doesn't exist in ${projectId}.`)

  if (values['delete-legacy']) {
    await deleteLegacy(db, household, store, projectId)
  } else {
    await copyToStore(db, household, store, storeName, projectId)
    // The rehearsal also exercises the delete step; emulator data needs no second confirmation.
    if (values.rehearse) await deleteLegacy(db, household, store, projectId, false)
  }
} catch (error) {
  if (error instanceof SetupError) {
    console.error(`\nMigration stopped. ${error.message}`)
  } else if (error instanceof z.ZodError) {
    console.error(`\nMigration stopped.\n${z.prettifyError(error)}`)
  } else {
    console.error('\nMigration failed.', error)
    console.error(
      'Check credentials: gcloud auth application-default login (with a quota project), or GOOGLE_APPLICATION_CREDENTIALS.',
    )
  }
  process.exitCode = 1
}

# Fearless Buyer: architecture

How the app is built today. Product behavior is in [`product.md`](product.md);
the reasons behind the main choices are in [`decisions/`](decisions/).

## Stack

- A root npm workspace owns `client/` and the single lockfile. Node 24.19.0
  (`.nvmrc`) and npm 11.19.0 (`packageManager`).
- `client/`: React 19, TypeScript (strict), Vite, Tailwind CSS v4, Radix UI,
  dnd-kit, Lucide, and Zod.
- Firebase Authentication (email/password), Cloud Firestore, and Firebase
  Hosting. There is no custom backend and no Cloud Functions
  ([ADR 004](decisions/004-no-custom-backend.md)).
- `vite-plugin-pwa` (Workbox) for the offline app shell and update prompt
  ([ADR 005](decisions/005-service-worker-with-prompted-updates.md)).

## Module map (`client/src/`)

| Path                           | Role                                                                                                                                                                                                                                                                         |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main.tsx`                     | Starts error capture, then mounts the app inside `ErrorBoundary` and `AuthProvider`                                                                                                                                                                                          |
| `App.tsx`                      | Auth gate, header, store switching, tabs, connection state, sign-out, and the store manager entry point                                                                                                                                                                      |
| `lib/firebase.ts`              | SDK setup, persistent multi-tab Firestore cache, emulator wiring, and the production config guard                                                                                                                                                                            |
| `lib/groceries.ts`             | Pure helpers: `sortSections`, `sortItemsByName`, catalog/list projection, list changes, `StaleRevisionError`, and `getErrorMessage`                                                                                                                                          |
| `lib/amounts.ts`               | Usual-amount helpers: defaults (1, count), visible labels ("×2", "1 lb"), and spoken descriptions                                                                                                                                                                            |
| `lib/prices.ts`                | Price helpers: parsing typed dollars into cents, labels ("$2.99/lb") and spoken forms, and the list's estimated total                                                                                                                                                        |
| `hooks/useLongPress.ts`        | Long-press (and context menu) detection for catalog rows; swallows the click that follows a long press                                                                                                                                                                       |
| `lib/reportError.ts`           | `reportError(context, error)`: logs to the console and forwards to the error log once it is installed                                                                                                                                                                        |
| `schemas/models.ts`            | Zod schemas for every Firestore document and form; TypeScript types come from `z.infer`                                                                                                                                                                                      |
| `services/groceries.ts`        | All Firestore writes ([ADR 002](decisions/002-plain-writes-for-list-changes.md), [ADR 006](decisions/006-services-as-module-singletons.md))                                                                                                                                  |
| `services/stores.ts`           | `createStore`, `renameStore`, `deleteEmptyStore` ([ADR 009](decisions/009-stores-as-scoped-subcollections.md))                                                                                                                                                               |
| `services/session.ts`          | `signOutOfDevice`: sign out, and clear the local cache and remembered store once changes have synced                                                                                                                                                                         |
| `services/errorLog.ts`         | `startErrorCapture`: sends reported errors, uncaught errors, and CSP violations to `errors` ([ADR 008](decisions/008-write-only-error-log.md))                                                                                                                               |
| `hooks/useStores.ts`           | Household membership check and the live, validated list of stores                                                                                                                                                                                                            |
| `hooks/useCurrentStore.ts`     | The selected store: saved per device (`lib/storeSelection.ts`), falling back to the first store                                                                                                                                                                              |
| `hooks/useCatalogSort.ts`      | Which stores' catalogs are sorted A–Z: saved per device (`lib/catalogSort.ts`), toggled in `StorePicker`                                                                                                                                                                     |
| `hooks/useStoreData.ts`        | Live listeners for one store's sections, catalog, list, and ordering; per-document validation                                                                                                                                                                                |
| `hooks/useConnectivity.ts`     | Browser online/offline state                                                                                                                                                                                                                                                 |
| `hooks/useConfirmThenClose.ts` | "✓ Moved"/"✓ Added" confirmation, then the exit animation                                                                                                                                                                                                                    |
| `hooks/useOperation.ts`        | Busy, error, and logging for user-triggered saves (`run`, `fail`, `clearError`)                                                                                                                                                                                              |
| `hooks/useIsScrolledDown.ts`   | Condensing app bar, with hysteresis                                                                                                                                                                                                                                          |
| `hooks/useIsScrolled.ts`       | Turns on the app bar's frosted background and divider as soon as the page scrolls                                                                                                                                                                                            |
| `hooks/useVisualViewport.ts`   | Fits open dialogs to the visible area above the iOS keyboard                                                                                                                                                                                                                 |
| `context/`                     | Auth provider, context value, and the guarded `useAuth` hook                                                                                                                                                                                                                 |
| `components/`                  | `AppHeader`, `StorePicker`, `CatalogTab`, `GroceryListTab`, `StoreManager` (with `SectionList`, `SectionItems`, `InlinePriceInput`, `SortableRows`, `SectionPicker`, `MoveItemDialog`), `ItemEditor`, `ConfirmDialog`, `Modal`, `LoginPage`, `UpdatePrompt`, `ErrorBoundary` |

Outside `client/`: `firestore.rules`, the rules tests in `tests/`,
`scripts/setupLocal.ts` and `scripts/setupProduction.ts` (Admin SDK
provisioning), `scripts/migrateToStores.ts` (the one-time move into stores),
shared helpers in `scripts/adminScript.ts`, and `data/catalogSeed.json`.

## Firestore model

Everything lives under one provisioned household, `households/{householdId}`
(`VITE_HOUSEHOLD_ID`, default `home`). Each store's data lives under
`…/stores/{storeId}` ([ADR 009](decisions/009-stores-as-scoped-subcollections.md));
below, `…` stands for `households/{id}/stores/{storeId}`.

| Document                           | Contents                                                                                                                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `households/{id}`                  | `memberUids` (the two Auth UIDs). Clients can read it but never write it.                                                                                              |
| `households/{id}/stores/{storeId}` | `name`, `sortOrder`, `sectionCount`, `lastSectionId`, `updatedAt`. Scripts use a name slug as the ID (`trader-joes`); the app uses auto IDs                            |
| `…/sections/{sectionId}`           | `name`, `sortOrder`, `itemCount`, `lastItemId`, `updatedAt`                                                                                                            |
| `…/catalog/{itemId}`               | `name`, `sectionId`, `sortOrder`, `updatedAt`, an optional usual amount (`quantity` with `unit`: `count`, `lb`, or `oz`), and an optional `priceCents` per unit        |
| `…/shoppingLists/active`           | `items`: a map of catalog item ID → `{ quantity, unit?, completed }`, plus list generation and timing events ([ADR 001](decisions/001-single-active-list-document.md)) |
| `…/shoppingTrips/{tripId}`         | Immutable completed-trip timing: `startedAt`, `finishedAt`, and `durationMs` (milliseconds). No item or shopper details.                                               |
| `…/metadata/ordering`              | `revision`, the management conflict check ([ADR 003](decisions/003-global-ordering-revision.md))                                                                       |
| `households/{id}/errors/{autoId}`  | Client error reports: `context`, `message`, `stack`, `userAgent`, `uid`, `createdAt`. Write-only ([ADR 008](decisions/008-write-only-error-log.md))                    |

- `priceCents` is a whole number of cents (0 to 999,999) so totals never
  round. It's per unit of the item's usual amount, and the estimate multiplies
  it by the list entry's quantity.
- IDs are permanent; position is only `sortOrder`. Rows are sorted by section
  order, then item order, then ID as a tie-breaker.
- Names and order always come from the catalog. The list stores only which
  items are chosen and whether they are checked. An item is hidden from the
  Catalog tab when it has a list entry, whether or not it's checked.
- `itemCount` and `lastItemId` on a section let the rules check that every item
  create, move, or delete updates the section's count in the same write.
  `sectionCount` and `lastSectionId` on a store do the same for sections, so
  the rules can require an empty store before deleting it.
- Until the old documents are deleted, the v1 paths directly under the
  household are readable but not writable, so an outdated phone's writes are
  rejected instead of diverging.

## Writes

`services/groceries.ts` has two kinds of write
([ADR 002](decisions/002-plain-writes-for-list-changes.md)):

- **List changes** (`updateSelection`: choose, check, uncheck, remove) are plain
  `updateDoc` calls on one `items.<id>` field. The same write identifies its
  list generation and appends a timing event when the item's checked or selected
  state changes. Firestore applies changes locally right away, queues them
  while offline, and rolls them back if the rules reject them. They don't
  block other controls.
- **Catalog details** (`saveUsualAmount`, `savePrice`) are also plain
  `updateDoc` calls. They aren't part of the store layout, so they don't bump
  the ordering revision. Renames and moves keep both.
- **Everything else** (`resetList`, `saveSection`, `saveCatalogItem`,
  `reorder`, `removeEmptySection`, `deleteCatalogItem`, and the store changes in
  `services/stores.ts`) runs in a transaction. Store changes don't use the
  ordering revision.
  These need a connection, so the UI disables them while offline, connecting,
  busy, or showing cached data.

Every service takes the `storeId` first and builds its references with
`getStoreRefs(storeId)`. Every management transaction calls `checkRevision`,
which reads that store's `metadata/ordering.revision` and throws `StaleRevisionError` if it doesn't match
the revision the user was looking at, and then writes `revision + 1`.
**This is a client convention.** The rules only check that the revision goes
up by exactly one; they don't require structural writes to bump it. Any new
management write must follow the same pattern
([ADR 003](decisions/003-global-ordering-revision.md)).

## Access control

- Every household path requires the signed-in user's UID in the household's
  `memberUids`. Everything else is denied by default.
- Clients can't create households or change membership. Only the Admin SDK
  setup scripts can. There is no sign-up screen, and the Firebase web config
  grants nothing on its own.
- The rules validate field sets, types, and non-blank names, along with:
  - section references and `itemCount` changes
  - single-entry list updates, checked against `changedItemId`
  - the empty-list reset
  - store creation and deletion together with the store's list and ordering
    documents, and `sectionCount` changes
  - references that stay within one store
  - revision increments
- Members can create error reports but nobody can read, change, or delete them
  from a client. A report must carry the writer's own `uid`, the server time,
  and only the known fields, each within a size limit.
- Deleting a catalog item requires the section's count to go down in the same
  write and the item to have no list entry.
- `tests/firestore.test.ts` covers these rules against the emulator: access,
  invalid writes, section integrity, concurrent edits, deletion races, reset,
  stores and cross-store isolation, denied reads and writes to the retired
  v1 paths, and the error log.

## Sync, offline, and errors

- `useStores` subscribes only after sign-in and unsubscribes on sign-out or
  unmount. `useStoreData` subscribes to the current store and resubscribes when
  it changes; `App` shows a store's data only once it matches the current store,
  and resets the tab, notices, and animations on a switch. Both report loading,
  denied, and error states separately.
- Each document is validated with `safeParse`. Invalid rows are hidden and
  counted (`invalidCount`). The UI warns about them and pauses store
  management, because management writes rebuild orders from the rows the client
  can see. New list stays available.
- `persistentLocalCache` (multi-tab) keeps the last snapshot in IndexedDB, so the
  app opens with poor or no signal. Cached data is never presented as a fresh
  server connection: `isFromCache` disables management.
- `getErrorMessage(error, 'load' | 'save')` turns FirebaseError codes into
  plain-language messages. Only `aborted` means "someone else made a change".
- Failures go through `reportError(context, error)`, which logs to the console.
  Once `startErrorCapture()` runs (from `main.tsx`), it also writes a report to
  `households/{id}/errors` for a signed-in member, along with uncaught errors,
  unhandled rejections, and `securitypolicyviolation` events. Repeats of the same
  context and message are sent once, and at most 20 reports per page load.
  Offline, reports wait in the local cache. Read them in the Firebase console.
- `signOutOfDevice(isOnline)`: when online, it waits up to 5 s for pending
  writes. If everything synced, it signs out, terminates Firestore, clears the
  IndexedDB cache, and reloads. Otherwise it only signs out, keeping unsynced
  changes.
- The exit animation is presentation only. Live snapshots are the source of
  truth and are reconciled without replaying animations or duplicating rows.

## Hosting, caching, and the service worker

- Hosting serves `client/dist` as a single-page app. Every response gets
  `nosniff`, a strict referrer policy, `X-Frame-Options: DENY`, and a
  `Permissions-Policy` that turns off camera, location, microphone, payment,
  and USB.
- A Content Security Policy runs in report-only mode
  (`Content-Security-Policy-Report-Only`). It allows only this origin for
  scripts, styles, fonts, workers, and the manifest; `data:` images; the
  Firestore, Identity Toolkit, and Secure Token APIs for connections; and the
  project's `firebaseapp.com` auth domain for frames. There is no report URL;
  the browser's `securitypolicyviolation` events reach the error log instead.
  Once the log stays clean after a deploy, rename the header to
  `Content-Security-Policy` to enforce it.
- `/assets/**` (hashed files) is cached for a year as immutable. Everything else,
  including `index.html`, `sw.js`, and the manifest, is `no-cache`.
- The service worker uses `registerType: 'prompt'` and precaches the app shell
  (`js, css, html, svg, png, woff2`). It doesn't serve navigations under `/__/`
  (Firebase reserved URLs). `UpdatePrompt` shows the reload banner. The service
  worker exists only in production builds.
- Vite splits `firestore`, `firebase`, `react`, and `vendor` chunks, so app
  deploys don't invalidate cached SDK code. The Firestore chunk (about 571 kB,
  including the persistent cache) sets `chunkSizeWarningLimit` to 600 kB.

## Testing and CI

- `npm run validate` runs lint, the format check, `typecheck` (app and Node
  config/scripts/tests), the production build, client Vitest/RTL tests, and the
  rules tests on fresh emulators (Java 21).
- GitHub Actions runs `validate` on every pull request and push to `main`.
  Dependabot opens weekly npm and Actions updates, with minor and patch updates
  grouped.
- There is no browser automation ([ADR 007](decisions/007-no-browser-automation.md));
  the phone and two-person checks are manual (see the release checklist in
  [`handoff.md`](handoff.md)).

## Known limits

- The single list document has Firestore's 1 MiB size limit and roughly one
  write per second, per store. That suits two people and a few stores, not
  large inventories.
- If both members choose the same item at almost the same moment, the later
  write can clear its checkmark (accepted).
- The error log has no retention or alerting. Check it after deploys and delete
  old reports in the console.
- One ordering revision per store means two people editing the store layout at
  once see a "try again" message. Finer-grained revisions are worth it only if
  that becomes a real nuisance.

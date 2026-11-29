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

| Path                           | Role                                                                                                                                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main.tsx`                     | Mounts the app inside `ErrorBoundary` and `AuthProvider`                                                                                                                                                                                  |
| `App.tsx`                      | Auth gate, header, tabs, connection state, sign-out, and the store manager entry point                                                                                                                                                    |
| `lib/firebase.ts`              | SDK setup, persistent multi-tab Firestore cache, emulator wiring, and the production config guard                                                                                                                                         |
| `lib/groceries.ts`             | Pure helpers: `sortSections`, catalog/list projection, list changes, `StaleRevisionError`, and `getErrorMessage`                                                                                                                          |
| `schemas/models.ts`            | Zod schemas for every Firestore document and form; TypeScript types come from `z.infer`                                                                                                                                                   |
| `services/groceries.ts`        | All Firestore writes ([ADR 002](decisions/002-plain-writes-for-list-changes.md), [ADR 006](decisions/006-services-as-module-singletons.md))                                                                                               |
| `services/session.ts`          | `signOutOfDevice`: sign out, and clear the local cache once changes have synced                                                                                                                                                           |
| `hooks/useHousehold.ts`        | Live listeners for the household, sections, catalog, list, and ordering; per-document validation                                                                                                                                          |
| `hooks/useConnectivity.ts`     | Browser online/offline state                                                                                                                                                                                                              |
| `hooks/useConfirmThenClose.ts` | "✓ Moved"/"✓ Added" confirmation, then the exit animation                                                                                                                                                                                 |
| `hooks/useOperation.ts`        | Busy, error, and logging for user-triggered saves (`run`, `fail`, `clearError`)                                                                                                                                                           |
| `hooks/useIsScrolledDown.ts`   | Condensing app bar, with hysteresis                                                                                                                                                                                                       |
| `context/`                     | Auth provider, context value, and the guarded `useAuth` hook                                                                                                                                                                              |
| `components/`                  | `AppHeader`, `CatalogTab`, `GroceryListTab`, `StoreManager` (with `SectionList`, `SectionItems`, `SortableRows`, `SectionPicker`, `MoveItemDialog`), `ItemEditor`, `ConfirmDialog`, `Modal`, `LoginPage`, `UpdatePrompt`, `ErrorBoundary` |

Outside `client/`: `firestore.rules`, the rules tests in `tests/`,
`scripts/setupLocal.ts` and `scripts/setupProduction.ts` (Admin SDK
provisioning), and `data/catalogSeed.json`.

## Firestore model

Everything lives under one provisioned household, `households/{householdId}`
(`VITE_HOUSEHOLD_ID`, default `home`).

| Document                 | Contents                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `households/{id}`        | `memberUids` (the two Auth UIDs). Clients can read it but never write it.                                                                        |
| `…/sections/{sectionId}` | `name`, `sortOrder`, `itemCount`, `lastItemId`, `updatedAt`                                                                                      |
| `…/catalog/{itemId}`     | `name`, `sectionId`, `sortOrder`, `updatedAt`                                                                                                    |
| `…/shoppingLists/active` | `items`: a map of catalog item ID → `{ quantity: 1, completed }`, plus `changedItemId` ([ADR 001](decisions/001-single-active-list-document.md)) |
| `…/metadata/ordering`    | `revision`, the management conflict check ([ADR 003](decisions/003-global-ordering-revision.md))                                                 |

- IDs are permanent; position is only `sortOrder`. Rows are sorted by section
  order, then item order, then ID as a tie-breaker.
- Names and order always come from the catalog. The list stores only which
  items are chosen and whether they are checked. An item is hidden from the
  Catalog tab when it has a list entry, whether or not it's checked.
- `itemCount` and `lastItemId` on a section let the rules check that every item
  create, move, or delete updates the section's count in the same write.

## Writes

`services/groceries.ts` has two kinds of write
([ADR 002](decisions/002-plain-writes-for-list-changes.md)):

- **List changes** (`updateSelection`: choose, check, uncheck, remove) are plain
  `updateDoc` calls on one `items.<id>` field plus `changedItemId`. Firestore
  applies them locally right away, queues them while offline, and rolls them
  back if the rules reject them. They don't block other controls.
- **Everything else** (`resetList`, `saveSection`, `saveCatalogItem`,
  `reorder`, `removeEmptySection`, `deleteCatalogItem`) runs in a transaction.
  These need a connection, so the UI disables them while offline, connecting,
  busy, or showing cached data.

Every management transaction calls `checkRevision`, which reads
`metadata/ordering.revision` and throws `StaleRevisionError` if it doesn't match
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
  - revision increments
- Deleting a catalog item requires the section's count to go down in the same
  write and the item to have no list entry.
- `tests/firestore.test.ts` covers these rules against the emulator: access,
  invalid writes, section integrity, concurrent edits, deletion races, and
  reset.

## Sync, offline, and errors

- `useHousehold` subscribes only after sign-in and unsubscribes on sign-out or
  unmount. It reports loading, empty, denied, and error states separately.
- Each document is validated with `safeParse`. Invalid rows are hidden and
  counted (`invalidCount`). The UI warns about them and pauses store
  management, because management writes rebuild orders from the rows the client
  can see. New list stays available.
- `persistentLocalCache` (multi-tab) keeps the last snapshot in IndexedDB, so the
  app opens with poor or no signal. Cached data is never presented as a fresh
  server connection: `isFromCache` disables management.
- `getErrorMessage(error, 'load' | 'save')` turns FirebaseError codes into
  plain-language messages. Only `aborted` means "someone else made a change".
- `signOutOfDevice(isOnline)`: when online, it waits up to 5 s for pending
  writes. If everything synced, it signs out, terminates Firestore, clears the
  IndexedDB cache, and reloads. Otherwise it only signs out, keeping unsynced
  changes.
- The exit animation is presentation only. Live snapshots are the source of
  truth and are reconciled without replaying animations or duplicating rows.

## Hosting, caching, and the service worker

- Hosting serves `client/dist` as a single-page app. Every response gets
  `nosniff`, a strict referrer policy, and `X-Frame-Options: DENY`.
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
  write per second. That suits two people and one store, not large inventories.
- If both members choose the same item at almost the same moment, the later
  write can clear its checkmark (accepted).
- One global ordering revision means two people editing the store layout at
  once see a "try again" message. Finer-grained revisions are worth it only if
  that becomes a real nuisance.

# 009: Stores are scoped subcollections

**Status:** Accepted (2026-11-30)

## Context

v1 assumed one store (Trader Joe's): sections, catalog, the active list, and
the ordering revision lived directly under the household. The household now
also shops at Target, and possibly more stores later. Each store has its own
walking route and products, so a shared catalog would mix two routes. A
second app, or a second household, would duplicate the code or the
membership.

## Decision

Each store is a document, `households/{h}/stores/{storeId}`
(`name`, `sortOrder`, `sectionCount`), and the v1 data moves under it
unchanged: `sections`, `catalog`, `shoppingLists/active`, and
`metadata/ordering`. Every service function takes a `storeId`, and the rules'
path helpers are scoped to one store, so references never cross stores.

- Each store has its own catalog, Grocery List, and ordering revision
  ([ADR 003](003-global-ordering-revision.md) now applies per store).
- Membership and the error log stay at the household level.
- Members add and rename stores in the app. A store can be deleted only when
  it has no sections, and never if it is the last store. `sectionCount` mirrors
  the section's `itemCount` pattern, because rules can't count a
  subcollection.
- A store is created in one write with its empty list and ordering record,
  and deleted in one write with them.
- The header shows the current store and opens a picker. The choice is saved
  per device in `localStorage` and falls back to the first store.
- An Admin script (`scripts/migrateToStores.ts`) copies the v1 data into
  `stores/trader-joes` with the same document IDs. During the transition the
  old paths were readable but not writable. After cleanup, the rules deny
  all client reads and writes to those paths.

## Consequences

- One app and one set of screens, rules, and services, all parameterized by
  store. Store-level features (store reordering, a combined list, shared
  items) can come later without another migration.
- The same product exists separately in each store's catalog. That's
  intentional: each has its own section and position.
- Creating or deleting a section also writes the store document.
- Releasing this needs an ordered deploy: rules, then the migration, then
  Hosting, and only after both phones update, deleting the old documents and
  the legacy rules (see [`../deploying.md`](../deploying.md)).

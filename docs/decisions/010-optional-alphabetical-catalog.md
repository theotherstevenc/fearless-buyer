# 010: A store's catalog can be sorted A–Z on each device

**Status:** Accepted (2026-12-12)

## Context

The catalog and Grocery List both follow the store's walking route: sections in
route order, then each item's custom position. That suits the Grocery List,
which is read while walking the store. The catalog is used differently: it is
scanned while planning a trip, often at home, to find a known item by name. In
a long catalog, store order makes that slower.

A toggle on the Catalog tab itself was tried first. It added a gap above the
list that looked broken. Sorting is a set-and-forget choice, so it doesn't
need to be one tap away while shopping.

## Decision

Each store row in the Stores dialog has a sort icon button that turns
alphabetical sorting on or off for that store's catalog. Store order stays the
default. The icon shows the current sort (a route icon for store order, a
highlighted A–Z icon for alphabetical), so the state is clear without relying
on color alone.

- A–Z compares names ignoring case and reading digits as numbers, with ties
  broken by ID so the order is stable.
- The setting is per store, because some catalogs are easier to scan by name
  than others. It is saved per device in `localStorage`, like the current
  store, and kept when signing out, because it is a display preference, not
  household data. It works offline. If storage is unavailable or unreadable,
  every catalog uses store order.
- The Grocery List and the store manager always use store order. Section and
  item positions are unchanged, so turning A–Z off restores the route at once.

## Consequences

- Sorting is applied when rendering. No Firestore data, rules, or schema
  changes are needed.
- The two members can sort the same catalog differently on their own phones.
- With A–Z on, the catalog no longer shows where an item sits in the store.
  The Grocery List still does.
- IDs of deleted stores can linger in the saved setting; they are harmless.

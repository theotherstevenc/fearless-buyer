# 001: One active-list document holds the whole trip

**Status:** Accepted (2026-11-22)

## Context

The Grocery List is small (tens of items), shared by two people, and cleared
completely at the start of each trip. Per-item list documents would make
**New list** a multi-document delete. That needs generation IDs or orphan
cleanup, or a backend just to clear the list.

## Decision

Store the trip in a single document, `shoppingLists/active`. Its `items` map is
keyed by catalog item ID; each entry is `{ quantity, completed }`. Names and
order are never copied into it; they come from the catalog. Reset replaces the
map with an empty one in a transaction.

Each list also has a `tripId`. Existing lists without one use `legacy` until
their next reset. The same item writes append state transitions with device
timestamps using `arrayUnion`, so Firestore preserves the order of accepted
writes while offline check times reflect when the items were tapped. The client
uses that order to find the first checkmark that completes the list. It saves
one immutable `shoppingTrips/{tripId}` record after sync; resetting the list
or deleting the store also archives any finished trip in the same transaction.
Only the timing record survives reset, not the item map or its transitions.

## Consequences

- Reset is a single atomic write, and the rules can check it directly.
- Single-entry updates must not overwrite each other, which leads to
  [ADR 002](002-plain-writes-for-list-changes.md).
- The active item map and event log share Firestore's 1 MiB document limit and
  about one sustained write per second. That suits short lists per trip for one
  household, not large shared inventories or lists kept indefinitely.
- `quantity` was stored from the start so a quantity control could follow. The
  usual-amount feature copies the catalog item's `quantity` (and `unit`, when
  it isn't a count) into the entry on selection.

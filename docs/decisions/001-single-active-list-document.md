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

## Consequences

- Reset is a single atomic write, and the rules can check it directly.
- Single-entry updates must not overwrite each other, which leads to
  [ADR 002](002-plain-writes-for-list-changes.md).
- The document is bound by Firestore's 1 MiB limit and about one sustained write
  per second. That suits one household, not large shared inventories. Move to
  per-item documents only if real use needs it.
- `quantity` was stored from the start so a quantity control could follow. The
  usual-amount feature copies the catalog item's `quantity` (and `unit`, when
  it isn't a count) into the entry on selection.

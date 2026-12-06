# 003: One global revision guards store-layout edits

**Status:** Accepted (2026-11-22)

Since [ADR 009](009-stores-as-scoped-subcollections.md), each store has its own
`metadata/ordering` revision; "global" now means global within a store.

## Context

Reordering rewrites `sortOrder` on many sections or items at once, based on the
order the user sees. If the other member changes the layout in the meantime, a
plain write would silently undo their edit.

## Decision

`metadata/ordering.revision` is a single counter. Every management transaction
(add, rename, move, reorder, delete) passes in the revision the user was
looking at. It reads the current revision and fails with a "try again" message
if they differ, then writes `revision + 1`.

## Consequences

- Simple and correct for two people. Occasionally a concurrent edit has to be
  redone.
- **The server doesn't enforce this.** The rules only check that the revision
  rises by exactly one; they don't require a structural write to bump it.
  Every new management write must call `checkRevision` in
  `services/groceries.ts` (which throws `StaleRevisionError` on a mismatch)
  and then save `revision + 1` in the same transaction.
- If conflicts become a real nuisance, consider per-section revisions or
  fractional `sortOrder` keys.

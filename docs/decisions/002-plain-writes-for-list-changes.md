# 002: List changes are plain writes; everything else is transactional

**Status:** Accepted (2026-11-27). Supersedes the original "every write is a
transaction" approach.

## Context

At first, every list change ran a transaction and an app-wide busy lock
disabled the controls until it finished. On a phone in a store, each tap waited
for a server round trip. Rows flickered back into view, and nothing worked
offline.

## Decision

Choose, check, uncheck, and remove are plain `updateDoc` writes of one
`items.<id>` field plus `changedItemId`. The rules use `changedItemId` to check
that only that one entry changed. These writes skip the busy lock.

Catalog, section, ordering, delete, and New list keep their transactions. The
UI disables them while offline, connecting, or busy.

## Consequences

- List changes apply on the device at once, queue offline, and sync in the
  background. If the rules reject a change, Firestore rolls it back and the app
  shows an error.
- If both members choose the same item at nearly the same moment, the later
  write can clear its checkmark. This is accepted.
- Store management and New list need a connection.
- Don't disable controls while list writes are syncing (`hasPendingWrites`);
  doing so made the header and New list flicker on every tap.

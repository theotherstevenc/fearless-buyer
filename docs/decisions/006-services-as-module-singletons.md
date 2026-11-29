# 006: Firebase and service modules are module-level singletons

**Status:** Accepted (2026-11-22)

## Context

There is one Firebase app, one Firestore instance, and one household per
deployment. Passing these through React context or dependency injection would
add structure with nothing to choose between.

## Decision

`lib/firebase.ts` exports `auth`, `db`, and `householdId`, created when the
module loads. `services/groceries.ts` builds its document references from them
at module level and exports plain async functions. Components and hooks import
the functions directly.

## Consequences

- Call sites stay simple and readable, in line with the project's preference
  for boring code.
- Unit tests mock the modules (`vi.mock`); the rules tests use the real SDK
  against the emulator.
- Supporting several households in one session would mean passing the household
  ID into the services. Do that only if multi-household support is ever
  planned.

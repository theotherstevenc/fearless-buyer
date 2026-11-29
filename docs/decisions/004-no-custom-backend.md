# 004: No custom backend; privileged setup runs locally

**Status:** Accepted (2026-11-22)

## Context

The app has two known users, one household, and no server-only logic. Cloud
Functions would add cost, deploy steps, and attack surface just to create
accounts and the household once.

## Decision

The browser talks directly to Firebase Auth and Firestore. The security rules
are the only access control. Membership is set once by
`scripts/setupProduction.ts` (Firebase Admin SDK with Application Default
Credentials, run from a developer machine), and `scripts/setupLocal.ts` does
the same for the emulators. There is no sign-up screen.

## Consequences

- Rules carry all the integrity checks: section counts, single-entry list
  updates, and the empty reset. The emulator rules tests must cover them.
- Clients can never create households or change `memberUids`.
- Adding a member or a second household means running a privileged script, not
  using the app.
- Anything that truly needs server-side code (scheduled jobs, imports) would
  reopen this decision.

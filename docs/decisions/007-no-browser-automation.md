# 007: No browser automation tests

**Status:** Accepted (2026-11-23)

## Context

Playwright tests were tried. On this machine, managed Chrome blocks DevTools
remote debugging a few seconds after launch, so the runs failed for reasons
unrelated to the app. The reference project, Subaru Where Are You, has no
browser automation either.

## Decision

Remove Playwright. Cover behavior with Vitest and React Testing Library
component tests and emulator rules tests. Check real-device behavior by hand
before each release.

## Consequences

- `npm run validate` and CI stay fast and reliable.
- The phone, two-person sync, offline, and VoiceOver checks are manual. They are
  listed in the release checklist in [`../handoff.md`](../handoff.md).
- Bringing automation back needs a non-managed browser and the user's approval.

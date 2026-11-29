# 008: Client errors go to a write-only Firestore collection

**Status:** Accepted (2026-11-28)

## Context

Every failure was logged with `console.error`, which nobody sees on a phone.
The trial Content-Security-Policy also needs somewhere to report violations.
A hosted service such as Sentry adds a third-party script, a CSP exception,
and another account. Cloud Error Reporting needs a logging endpoint, which
[ADR 004](004-no-custom-backend.md) rules out.

## Decision

Clients write error reports to `households/{id}/errors`. The rules let a member
create a report with a fixed set of size-limited fields, their own `uid`, and
the server time. No client can read, update, or delete reports; they are read
in the Firebase console.

All logging goes through `reportError` in `lib/reportError.ts`, which logs to
the console and forwards to a sink. `services/errorLog.ts` installs the
Firestore sink at startup and also listens for uncaught errors, unhandled
rejections, and `securitypolicyviolation` events. The CSP has no report URL;
report-only violations arrive through those events.

## Consequences

- Production errors are visible without a backend or a third-party script.
- Only signed-in members can report, so login-screen failures stay in the
  console.
- Each page load sends each distinct error once and at most 20 reports, which
  bounds cost if something loops. Reports have no retention or alerting.
- Components and their tests depend only on `lib/reportError.ts`, not on
  Firebase.

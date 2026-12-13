# Architecture decisions

Short records of choices that shaped Fearless Buyer and would be costly to
reverse or easy to undo by accident. Each one gives the context, the decision,
and its consequences. When a decision changes, add a new record that supersedes
the old one instead of rewriting history.

| ADR                                                | Decision                                                        | Status   |
| -------------------------------------------------- | --------------------------------------------------------------- | -------- |
| [001](001-single-active-list-document.md)          | One active-list document holds the whole trip                   | Accepted |
| [002](002-plain-writes-for-list-changes.md)        | List changes are plain writes; everything else is transactional | Accepted |
| [003](003-global-ordering-revision.md)             | One global revision guards store-layout edits                   | Accepted |
| [004](004-no-custom-backend.md)                    | No custom backend; privileged setup runs locally                | Accepted |
| [005](005-service-worker-with-prompted-updates.md) | A service worker caches the app shell; updates are prompted     | Accepted |
| [006](006-services-as-module-singletons.md)        | Firebase and service modules are module-level singletons        | Accepted |
| [007](007-no-browser-automation.md)                | No browser automation tests                                     | Accepted |
| [008](008-write-only-error-log.md)                 | Client errors go to a write-only Firestore collection           | Accepted |
| [009](009-stores-as-scoped-subcollections.md)      | Stores are scoped subcollections                                | Accepted |
| [010](010-optional-alphabetical-catalog.md)        | A store's catalog can be sorted A–Z on each device              | Accepted |

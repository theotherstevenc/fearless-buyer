# Fearless Buyer architecture review

_Reviewed 2026-11-28 against `main` at `fa181fb` plus the uncommitted `docs/plan.md` edits._
_Scope: extensibility, sustainability, maintainability, reliability, security, and
the unfinished items in `docs/plan.md`. This was a research-only pass; the review
made no code changes._

## Summary

Fearless Buyer is a small, well-built app of about 3,800 lines of source, tests,
rules, and scripts. It has a clear purpose and few moving parts. The core choices
suit a two-person, one-store grocery app: no backend, Firestore with strict rules,
a single active-list document, revision-checked management writes, and a
persistent offline cache. The baseline is healthy:

| Check                             | Result                                                   |
| --------------------------------- | -------------------------------------------------------- |
| `npm run lint`                    | Pass                                                     |
| `npm run format:check`            | Pass                                                     |
| `npm test` (client)               | 55/55 pass                                               |
| `npm run build`                   | Pass; largest chunk is `firestore` at 571 kB (171 kB gz) |
| `npm audit --omit=dev` (per plan) | 0 advisories                                             |
| Emulator rules tests              | 21 tests (not rerun here; per the plan they last passed) |

The main risks are not in the code quality itself:

1. **Knowledge concentration.** `docs/plan.md` is ~1,000 lines that mix the spec,
   design decisions, and a dated session log. Parts of it are now stale.
2. **Untyped edges.** `scripts/` and `tests/` are never type-checked, and
   `tests/firestore.test.ts` currently has type errors that `validate` does not
   catch.
3. **No automation.** There is no CI, so `npm run validate` depends on someone
   remembering to run it.
4. **Brittle failure modes.** One malformed document, or a third household
   member, makes the whole app unusable.
5. **Unfinished offline story.** Without a service worker, the app cannot cold-start
   in a store with no signal, which is the scenario the app most needs to handle.

None of these is urgent for a two-person app that works today. Most are cheap to
fix, and fixing them makes future changes safer.

---

## 1. What is working well (keep these)

- **Simple architecture.** There is no router, no state library, and no Cloud
  Functions. `App.tsx` gates on auth, `useHousehold` subscribes, `services/`
  writes, and `lib/groceries.ts` holds pure projection logic. This is the
  "boring" code the project guidelines ask for.
- **Defense in depth on data.** Zod validates data at the client boundary
  (`schemas/models.ts`), and `firestore.rules` independently validates shapes,
  name lengths, section reference counts, and list-entry integrity, with a
  default-deny catch-all.
- **Rules tests exercise the real services.** `tests/firestore.test.ts` drives
  `services/groceries.ts` against the emulator and covers concurrency cases such
  as delete versus select and reset versus edit. This is unusually thorough for
  an app this size.
- **Careful provisioning.** `scripts/setupProduction.ts` refuses `demo-`
  projects, requires retyping the project ID, refuses placeholder emails, never
  sets passwords, and runs as one atomic batch. `rehearse:production` tests it
  safely.
- **Deliberate offline design.** Optimistic list writes use `updateDoc`, while
  structural writes use transactions and are blocked offline. The trade-offs are
  written down.
- **Sensible Hosting headers.** Hashed assets are cached as immutable,
  `index.html` uses `no-cache`, and `nosniff`, `X-Frame-Options: DENY`, and
  `Referrer-Policy` are set.
- **Accessibility is designed in.** The UI has keyboard move controls alongside
  drag, focus restoration after exits and inline edits, live-region
  announcements, and reduced-motion handling.

---

## 2. Findings and recommendations

Priority key: **P1** do soon (cheap, meaningful risk reduction) · **P2** worthwhile
next · **P3** only when the need arises.

### 2.1 Documentation and knowledge management

**P1: Split `docs/plan.md` into durable docs and a log.**
At 997 lines, the plan serves as the spec, the architecture doc, the decision
record, the session handoff, and the changelog all at once. Several parts now
contradict the code or each other:

- "No remote is configured" and "Still pending: the `docs` commit"
  (`plan.md` around lines 680–690) are obsolete.
- "Remaining implementation order" items 3–5 are done but not marked done.
- "Verification and acceptance" still lists search, "x1 is hidden; multiples
  display", and quantity tests, but search and the quantity UI were removed.
- "UX and visual direction" mentions "explicit catalog edit controls"; the
  catalog Edit action was removed on 2026-11-27.
- "Implementation todos" 1–8 have no status.

Suggested structure:

| File                             | Content                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `docs/product.md`                | "Confirmed v1 behavior" (the spec), kept current                                                                               |
| `docs/architecture.md`           | Firestore model, access control, sync/offline model, module map                                                                |
| `docs/decisions/NNN-*.md`        | Short ADRs, for example single active-list doc, global ordering revision, plain writes for list changes, no service worker yet |
| `docs/handoff.md` (or `plan.md`) | Only "Start next session with", open items, and boundaries, kept under ~100 lines                                              |
| Git history and PR descriptions  | The dated session narrative, which is already captured there                                                                   |

This reduces the time a new contributor (or a future AI session) needs to
separate current truth from history.

**P2: Add a short "How data flows" section to `README.md`.**
A five-line diagram covering snapshot → `useHousehold` → `groupGroceries` →
tabs, and UI → `services` → Firestore → rules, would make onboarding faster.

### 2.2 Build, tooling, and CI

**P1: Type-check `scripts/` and `tests/`.**
`client/tsconfig.json` includes only `client/src`. `tsx` and Vitest strip types
without checking them. Type-checking the two folders with an ad-hoc `tsc` call
reports real errors at `tests/firestore.test.ts:38-39`: the
`@firebase/rules-unit-testing` Firestore type does not match the modular
`Firestore` type. Add a root `tsconfig.json` (or `tsconfig.node.json`) that
covers `scripts/**/*.ts`, `tests/**/*.ts`, and `vitest.emulator.config.ts` with
`types: ["node"]`. Add `tsc -p tsconfig.node.json --noEmit` to `validate`, and
fix the two errors with a typed adapter or a commented cast.

**P1: Add CI (GitHub Actions).**
There is no `.github/` folder. A single workflow on pull requests and `main`
that runs `npm ci`, `lint`, `format:check`, the type checks, `build`, `test`,
and `test:rules` (the emulator needs Java, available through
`actions/setup-java`) protects the main branch at no cost. Without it, the
"last validated" notes in the plan are the only record of quality. Add
Dependabot or Renovate for weekly grouped dependency PRs at the same time.

**P2: Declare cross-workspace dependencies explicitly.**
`scripts/setupProduction.ts` imports `zod` and `client/src/schemas/models`, but
the root `package.json` does not list `zod`. It works only because npm hoists
it. Add `zod` to the root `devDependencies`, or move shared schemas into a small
`shared/` workspace if more code becomes shared.

**P2: Plan the dependency majors.**
`npm outdated` shows ESLint 10, `eslint-plugin-react-hooks` 7 (which adds the
React Compiler rules), `lucide-react` 1.x, `jsdom` 31, `@testing-library/jest-dom`
8, and TypeScript 7. None is urgent. Take them one at a time on separate
branches once CI exists, rather than as one large upgrade.

**P3: Add test coverage reporting.**
Running Vitest's `--coverage` occasionally would show gaps, such as
`useHousehold` (below), without setting a coverage target.

### 2.3 Data layer and Firestore model

**P1: One bad document should not take down the app.**
`useHousehold.ts:89-108` runs `schema.parse` over every section and catalog
document inside the snapshot handler. If any single document fails validation
(for example a field added by a future version, or a hand edit in the console),
`fail()` replaces all data with an error screen for both members. Recommended
fix: use `safeParse` per document, skip and log invalid rows, and show a
non-blocking warning. Keep the hard failure for structurally required
documents, such as the household, the list, and the ordering record.

**P1: Stop hard-coding exactly two members on the client.**
`householdSchema` uses `memberUids: z.array(z.string()).length(2)`
(`schemas/models.ts:18`). The rules do not enforce two members, and the setup
script enforces two separately. If a third member is ever added, every client
fails with a schema error. Use `.min(1)` on the client and keep the "exactly
two" policy in the provisioning script only.

**P2: Refactor `useHousehold` around one subscription helper.**
The hook repeats the same `onSnapshot` / `try` / `parse` / `publish` / `fail`
block five times, and readiness depends on the magic number
`ready.size !== 5` (`useHousehold.ts:59`). A small local helper such as
`subscribe(key, ref, parse)` with a `REQUIRED_KEYS` constant removes about 60
lines and makes adding a collection a one-line change. At the same time:

- Remove the unused `hasPendingWrites` (also listed in the plan's tidy-ups).
- Add a `renderHook` test. This hook is the app's most important logic and has
  no direct test; `App.test.tsx` mocks it.

**P2: Classify errors by Firebase error code, not message text.**
`getErrorMessage` (`lib/groceries.ts:60-69`) checks for substrings such as
`'permission-denied'` and `'offline'`. Use `error instanceof FirebaseError` and
`error.code` (`permission-denied`, `unavailable`, `failed-precondition`,
`aborted`, `resource-exhausted`). The current "Could not save" text also appears
for read and subscription failures; split read and write wording. The
revision-conflict errors thrown by `services/groceries.ts` would be clearer as
one typed error, for example `class StaleRevisionError extends Error`, that the
UI can recognize and answer with an automatic retry or a "Refresh" action.

**P2: Make `services/groceries.ts` explicit about its dependencies.**
The module builds Firestore references at import time (`services/groceries.ts:23-27`)
from the `db` and `householdId` singletons. This is fine for one household.
However, importing it runs Firebase setup, which can throw when the environment
is missing, and it ties the service to one household. If multi-household or
better testability is ever needed, a `createGroceryService(db, householdId)`
factory is the boring, explicit next step. Until then, leave it as is and note
it in an ADR.

**P2: Consolidate sorting.**
`ItemEditor.tsx` and `MoveItemDialog.tsx` sort sections by `sortOrder` only,
while `groupGroceries` also breaks ties by `id`. Export one
`sortSections(sections)` helper from `lib/groceries.ts` so every view orders the
store route the same way.

**P3: Document the ordering-revision lock as a client convention.**
Every management write (rename, add, move, reorder, delete) checks and
increments one global `metadata/ordering.revision`. This is simple and correct
for two people. However, the rules enforce only that the revision increases by
exactly one (`firestore.rules:109-112`); they do not require structural writes
to bump it. Write this down in the architecture doc so a future change does not
assume the server enforces it. Revisit (for example with per-section revisions
or fractional `sortOrder` keys) only if conflict errors actually appear.

**P3: Keep the scale limits in view.**
The single active-list document (1 MiB limit, about one write per second
sustained) and the transaction size of `reorder` (rewrites every row) are fine
at 69 items. The plan already says to move to per-item documents only when
needed. Keep that rule; do not change it pre-emptively.

### 2.4 UI and component structure

**P1: Allow signing out while offline.**
Sign-out goes through `operate()` (`App.tsx:230`), which returns early when
`!isOnline` (`App.tsx:48-51`). `signOut` does not need the network, so a member
can get stuck signed in on a borrowed or shared device in a dead zone. Call
`signOut` directly. When the planned cache clearing is added, run
`terminate(db)` followed by `clearIndexedDbPersistence(db)` before or after
sign-out.

**P2: Extract one `useOperation` hook.**
`App.tsx:46-66` and `StoreManager.tsx:76-89` implement the same
busy/error/try/catch/log pattern, and `ItemEditor` and `MoveItemDialog` repeat
it inline. A single `useOperation()` that returns
`{ run, isBusy, error, clearError }` removes duplication and keeps error
handling consistent. Keep it small; it should not become a general state
library.

**P2: Decompose `StoreManager.tsx` (351 lines).**
The component is over the ~200-line guideline. Natural seams are:

- `SectionList` (sections `SortableRows` and its actions)
- `SectionItems` (one section's card and items)
- `ConfirmDeleteDialog`, one generic confirm dialog (title, description,
  confirm label, `onConfirm`) that replaces the two near-identical delete
  modals. `GroceryListTab`'s reset dialog and the sign-out dialog in `App.tsx`
  can reuse it too.

Similarly, the `HouseholdApp` body in `App.tsx` could move its header into an
`AppHeader` component.

**P3: Memoize projections only if profiling shows a need.**
`groupGroceries` runs on every render and is O(sections × items). That is
negligible at 69 items, so leave it, in line with "don't optimize prematurely".

**P3: Tie animation durations to one source.**
`CATALOG_EXIT_DURATION_MS`, `MODAL_EXIT_MS`, and the CSS keyframes are kept in
sync by comments. Defining them once as CSS custom properties and reading them
in TypeScript, or the reverse, removes that coupling. This is low priority.

### 2.5 Offline and PWA (the plan's main open item)

**P1: Ship the service worker.**
Persistent Firestore data does not help if the HTML and JavaScript cannot load.
Recommendations for `vite-plugin-pwa` (as a devDependency):

- Use `generateSW` with precaching of the hashed `assets/**` plus `index.html`,
  and `navigateFallback: '/index.html'` for the single-page app.
- Use `registerType: 'prompt'` with a small "Update available, reload" banner,
  rather than `autoUpdate`. Silently reloading during a shopping trip could
  interrupt a check-off. `index.html` still stays fresh because the service
  worker checks for updates on each navigation.
- Serve `sw.js` and `manifest.webmanifest` with `Cache-Control: no-cache` (the
  current `**` rule already does this; verify after the build adds them).
- Add a web app manifest (name, icons, `display: standalone`, theme colors) so
  "Add to Home Screen" opens without browser chrome.
- Test the exact failure mode from the plan: load the app, enable airplane mode,
  force-quit Safari, reopen, and check items off.
- Exclude `/__/auth/**` (Firebase Auth handler routes) from navigation fallback.

**P2: Use Firestore's connection state together with `navigator.onLine`.**
On iOS, `navigator.onLine` is unreliable: it often reports "online" on captive
or poor Wi-Fi. The app already uses `isFromCache`, which is the better signal.
Consider basing "Offline Buyer" on `isFromCache` as well, with a short debounce,
so the header matches what Firestore can actually do.

### 2.6 Security and privacy

**P1: Keep local credentials out of reach of Git.**
`docs/list.md` is untracked but **not** Git-ignored, and it contains plaintext
local emulator passwords next to the grocery list. These are emulator-only
accounts, but a casual `git add docs/` would publish them in this public
repository. Move the credentials to a password manager or a Git-ignored file
(for example `*.local.md`), or add `docs/list.md` to `.gitignore`.

**P2: Add a Content Security Policy header.**
`firebase.json` lacks `Content-Security-Policy` and `Permissions-Policy`. A CSP
allowing `'self'` for scripts and styles (fonts are bundled), plus
`connect-src` for `*.googleapis.com`, `*.firebaseio.com`, and
`identitytoolkit`/`securetoken`, and `frame-src` for the Firebase Auth domain,
is achievable because the app has no third-party scripts. Try it as
`Content-Security-Policy-Report-Only` first.

**P2: Clear the on-device cache on sign-out** (already a plan tidy-up). This
matters most for shared or borrowed devices. See 2.4.

**P3: Consider Firebase App Check and Auth hardening.**
The rules already limit data to members, so App Check (reCAPTCHA Enterprise)
mainly limits quota abuse and is optional. In the Firebase console, confirm
that email-enumeration protection is on and that public sign-up is disabled
(the provisioning model assumes this).

**P3: Reduce rule read costs if usage grows.**
Each rule evaluation calls `get()` on the household document. At this scale
the cost is trivial. Custom claims (`request.auth.token.household == ...`)
would remove that read if it ever matters.

### 2.7 Observability

**P2: Capture production errors somewhere.**
All errors go to `console.error`, which nobody sees on a phone. Options, from
lightest to heaviest:

1. Write client errors to a write-only `households/{id}/errors` collection
   (rules: member create only, size-limited, no read).
2. Use Google Cloud Error Reporting through a tiny logging endpoint (this adds a
   backend, so probably not worth it).
3. Use a hosted service such as Sentry (adds a third-party script and affects
   the CSP).

Option 1 fits the "no backend" constraint.

### 2.8 Testing strategy

The current tests are well balanced, with pure logic, component behavior, and
emulator integration all covered. Gaps worth closing:

- `useHousehold` has no direct test (see 2.3).
- `services/groceries.ts` revision-conflict paths are covered by the emulator
  tests; an explicit stale-revision test for `reorder` and `saveSection`
  would also help.
- There is no automated smoke test of the production build. A post-build check
  that `dist/index.html` references existing assets, and later that the
  service worker precache manifest exists, is cheap.
- Browser end-to-end tests were removed at the user's request. Keep the manual
  phone checklist from the plan in `docs/handoff.md` as a short, reusable
  release checklist instead of repeating it in each session entry.

---

## 3. Status of the unfinished `plan.md` items

| Plan item                                                                 | Recommendation                                                                                                                             | Priority |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| Phone check of deployed build (app bar, pickers, icons, zoom, etc.)       | Turn into a reusable release checklist in `docs/handoff.md`; run before each deploy                                                        | P1       |
| Service worker (`vite-plugin-pwa`)                                        | Do next; see 2.5 for configuration                                                                                                         | P1       |
| Remove unused `hasPendingWrites`                                          | Fold into the `useHousehold` refactor (2.3)                                                                                                | P2       |
| Immediate mouse drag on desktop                                           | Use `MouseSensor` with `{ distance: 6 }` and keep `TouchSensor` with the 300 ms delay; a one-line change in `SortableRows.tsx`             | P3       |
| Clear Firestore cache on sign-out                                         | Do together with the offline sign-out fix (2.4)                                                                                            | P2       |
| Manual checks: two-person sync, offline errors, VoiceOver, live dark mode | Add to the release checklist; the two-person sync is already covered by emulator tests                                                     | P2       |
| Seed import or migration tooling                                          | Defer. `setup:production --seed` covers first-time setup. If needed, add a separate idempotent `import:catalog` script with a dry-run mode | P3       |
| Quantity UI (v2)                                                          | The schema and rules already support it. When designed, add it to `GroceryListTab` only                                                    | P3       |
| Catalog search (removed, may return)                                      | The filter still exists in `groupGroceries`. Remove the unused `search` parameter now, or add a test that keeps it alive                   | P3       |
| Each commit, push, PR, merge, and deploy needs approval                   | Unchanged. CI (2.2) supports this by making each approval decision better informed                                                         | —        |

---

## 4. Suggested sequencing

Each step is small and independently shippable. Each needs its own approval
for commit, push, PR, and deploy, per the project's boundaries.

1. **Hygiene (an hour or two):** add `docs/list.md` to `.gitignore` or move the
   credentials; add the root `tsconfig` for scripts and tests and fix the two type
   errors; add `zod` to the root devDependencies; fix offline sign-out.
2. **CI:** add a GitHub Actions workflow running `validate`, plus Dependabot.
3. **Resilience:** use per-document `safeParse` in a refactored `useHousehold`,
   loosen the member-count check, classify Firebase errors by code, and add a
   hook test.
4. **Offline:** add the service worker and manifest with an update prompt, clear
   the cache on sign-out, and run the airplane-mode test on a phone. _Done
   (#13); deployed and phone-checked on 2026-11-29._
5. **Docs:** split `plan.md` into product, architecture, ADRs, and handoff, and
   add the release checklist.
6. **Structure:** add `useOperation`, a generic confirm dialog, and
   `StoreManager` decomposition, with one shared `sortSections`.
7. **Hardening:** add a CSP in report-only mode, then enforce it; add lightweight
   error capture. _Done (#16); deployed on 2026-11-29 with the CSP in
   report-only mode. Enforce it once the `errors` log stays clean._
8. **As needed:** dependency majors, mouse-drag tweak, quantity UI, search,
   import tooling.

## 5. Things deliberately not recommended

- **A state library (Redux, Zustand, TanStack Query).** One subscription hook
  and props are enough at this size.
- **A client router.** Two tabs and modals do not need URLs. Add one only if
  deep links (for example "open the store manager") become a requirement.
- **Cloud Functions.** The rules and transactions already enforce integrity. A
  backend would add deploy, cold-start, and cost overhead for no current gain.
- **Per-item list documents or fractional ordering.** Make these changes only if
  measured limits are reached, as the plan already says.
- **Browser end-to-end automation.** It was removed by user choice. The
  emulator tests plus a manual phone checklist are a reasonable substitute here.

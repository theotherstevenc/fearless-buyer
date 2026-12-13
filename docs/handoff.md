# Fearless Buyer handoff

The short "where are we" file. Update it at the end of each working session
and keep it under about 100 lines. Durable knowledge lives elsewhere:

- [`product.md`](product.md): what the app does (v1 behavior)
- [`architecture.md`](architecture.md): how it's built
- [`decisions/`](decisions/): why, as short ADRs
- [`architecture-review.md`](architecture-review.md): the review and the roadmap
- [`../README.md`](../README.md): setup, development, validation, and routine releases
- [`deploying.md`](deploying.md): new project setup, production setup, and the stores migration

Dated session history from before this split is in Git
(`git log --follow docs/handoff.md`).

## Status

- v1 is live at https://fearless-buyer.web.app (Firebase project
  `fearless-buyer`). Multiple stores is merged (#20); production migration
  copy and Hosting deployment were previously completed. Both phones are
  updated, and the user confirmed production legacy-document deletion.
- Legacy-read rule removal and expanded denial tests are merged (#21).
  Final production rules deployment and post-deploy phone checks are not
  yet confirmed.
- Roadmap: `architecture-review.md` §4, one branch per step.
  - Done: 1 Hygiene (#5), 2 CI (#6), 3 Resilience (#12), 4 Offline (#13),
    5 Docs (#14), 6 Structure (#15), 7 Hardening (#16).
  - Next: 8 As needed.
- Rules-only changes need only a rules deploy; no Hosting build or deploy.
- Branch `fix-ios-keyboard-modal-position` keeps dialogs above the iOS
  keyboard and opens the keyboard immediately when adding a store. The user
  checked it on an iPhone; some movement as the keyboard opens is expected.
  Committed locally only; not pushed or deployed.

## Start next session with

1. With approval, push `fix-ios-keyboard-modal-position`, open a PR, merge,
   then build and deploy Hosting. `npm run lint`, root type-check, build, and
   all 102 client tests passed; rules are unchanged. Run the Layout check below
   on a phone after deploying.
2. Confirm whether #21's rules were deployed. If not, with approval run
   `./node_modules/.bin/firebase deploy --only firestore:rules --project fearless-buyer`.
   Check both phones can load and switch stores and sync a list change.
   Do not repeat the production migration copy or legacy deletion.
   `npm run validate` passed for #21: lint, formatting, root type-check,
   production build, 100 client tests, and 32 rules tests.
3. Check `households/home/errors` in the Firebase console for CSP violations
   and other errors from real-world use. If it stays clean until about
   2026-12-06, enforce the CSP by renaming the header in `firebase.json`.
4. On `main`, pull, then create a branch per Step 8 item and plan each one when
   you start it. Suggested order: Dependabot majors #8–#11, one PR at a time;
   then an immediate mouse drag on desktop instead of the 300 ms hold; then
   quantity UI, search, and seed import tooling as wanted.
5. Note any problems found in everyday use as open items.

## Release checklist

Run after each production deploy, on a phone (iPhone 13 mini is the smallest
target). Note anything that fails as an open item. Last run: 2026-11-29, all
passed.

- [ ] **Airplane mode:** load the app from the home screen, enable airplane mode,
      force-quit it, then reopen. It opens. Check items off, reconnect, and
      confirm they sync to the other device.
- [ ] **Update banner:** after a later deploy, the "new version" banner appears
      and reloads only when tapped.
- [ ] **Two-person sync:** choose, check, remove, and New list on one device and
      watch the other. Edit the store layout on both at once; one gets a
      "try again" message and nothing is lost.
- [ ] **Offline errors:** offline, the header reads "Offline Buyer", and store
      management and New list are disabled. List changes still work.
- [ ] **Stores:** switch between Trader Joe's and Target online and in airplane
      mode; each shows its own catalog and list, and the choice survives a
      reopen. New list clears only the current store. Choose items in one store
      on one phone while the other phone is in the other store; both sync.
      Add, rename, and (when empty) delete a store; offline those are disabled.
- [ ] **Sign out:** online and synced, sign out, then sign back in; data reloads
      from the server. Offline, sign-out keeps the cached data.
- [ ] **Layout:** the header and tabs condense when scrolling. As soon as the
      page scrolls, the full-width bar turns frosted and faintly tinted
      (content blurs beneath it) with a hairline, in both states. Sticky store
      manager headings fade, card corners stay rounded, and dialog headers stay
      fixed. Inputs don't zoom on iOS. Renaming a store, adding a store, and
      adding an item keep the dialog and field above the keyboard, and adding a
      store opens the keyboard without an extra tap. Section pickers close with
      "✓ Moved" or "✓ Added". The favicon and home-screen icon look right.
- [ ] **Selection:** rapid catalog taps each animate out, and none come back.
- [ ] **Reordering:** a long-press drag works on touch, and the arrow buttons
      work from a keyboard.
- [ ] **Dark mode:** switch the system theme while the app is open; it follows.
- [ ] **VoiceOver:** tabs, checkboxes, row actions, dialogs, and the connection
      announcements read sensibly in a logical order. The store switch reads
      "Switch store. Current store: …".

## Open items

- The CSP is report-only until the `errors` log stays clean (see above).
- 15 moderate dev-only `npm audit` advisories (inside `firebase-tools` and
  `firebase-admin`) are accepted until upstream fixes them; production
  dependencies report 0.
- `docs/list.md` is the user's private, Git-ignored list. Leave it untouched.

## Working agreements

- Every commit, push, pull request, merge, and deploy needs separate, explicit
  approval.
- Before the first commit in a session, verify the repo-local Git identity and
  GPG signing. Don't change the global config.
- Branches are kebab-case with a type prefix. Commit and PR titles are
  lowercase Conventional Commits.
- Install tools as local devDependencies, never globally. Run npm as
  `npm exec --yes --package=npm@11.19.0 -- npm …` after `nvm use`.
- Don't run `setup:local` while the persisted local household exists. Stop
  `npm run dev` with a single Ctrl-C so the emulator export completes.
- Never point tests or scripts at the live household. Rules tests use
  `demo-fearless-buyer-tests`. With emulators already running, use
  `./node_modules/.bin/vitest run --config vitest.emulator.config.ts`.
- Don't inspect production data to build features. Production provisioning or
  data changes need explicit approval.
- Use fictional fixtures in tests. Don't invent store facts or seed production
  automatically.

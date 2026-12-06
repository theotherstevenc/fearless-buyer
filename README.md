# Fearless Buyer

A small, shared grocery list for a two-person household. Keep a catalog of the things you usually buy, arranged in the order you walk through each store you shop at. Pick what you need, then shop down a list that's already sorted for the trip.

Changes sync in real time, so you can both add to the list from home and check things off in the aisles without stepping on each other.

## What it does

- **Catalog:** your reusable groceries, in store order. Select an item to add it to the list. Use **+** in the header to add something new.
- **Grocery List:** what you've picked for this trip, in the same order. Check items off as they go in the cart, or remove anything you no longer need. When you're done, **New list** clears the trip and leaves your catalog as it was.
- **Stores:** tap the store name in the header to switch stores or add one. Each store has its own catalog, list, and layout.
- **Store management:** create sections that match your store's layout, then drag items and sections into place. Arrow buttons offer a keyboard-friendly alternative to dragging.
- **Two members, one household:** both accounts can shop and edit. Firestore security rules keep everyone else out.
- **Works with no signal:** add it to your home screen and it opens even in a dead zone. Changes sync when you reconnect. When a new version is ready, a banner offers to reload; the app never reloads on its own mid-trip.
- **Signing out:** when every change has synced, signing out also clears the household data from the device. Offline, the data stays so nothing is lost.

## Built with

React 19, TypeScript (strict), Vite, Tailwind CSS v4, Radix UI, dnd-kit, Zod, Firebase Authentication, and Cloud Firestore, served by Firebase Hosting. There is no custom backend.

## Before you start

You'll need:

- **Node.js 24.19.0** (pinned in `.nvmrc`). [nvm](https://github.com/nvm-sh/nvm) makes this easy.
- **npm 11.19.0** (pinned in `package.json`). The commands below run it through `npm exec`, so you don't have to change your global npm.
- **Java 21 or newer**, which the Firestore emulator requires. For example, Homebrew's `openjdk@21`.

All tooling, including the Firebase CLI, is installed locally as a project dependency. Nothing needs to be installed globally.

## Getting set up

From the repository root:

```bash
source "$HOME/.nvm/nvm.sh"
nvm use
npm exec --yes --package=npm@11.19.0 -- npm install
```

### Create a local household (first time only)

The app runs against local Firebase emulators, so no real Firebase project is involved. In one terminal, start the emulators:

```bash
npm run emulators
```

In a second terminal, create two local accounts and a household with two empty stores (Trader Joe's and Target):

```bash
npm run setup:local
```

The script prints two sign-in emails (`buyer1@example.test` and `buyer2@example.test`) with freshly generated passwords. Those passwords aren't saved anywhere, so jot them down before pressing Enter. If you lose them, you can reset them in the Emulator UI at http://127.0.0.1:4000.

Once a household exists, running `setup:local` again leaves it alone. You don't need to run it after this first time.

If your local household was created before stores existed, the app shows "No stores yet". With the emulators running, move its data into a Trader Joe's store (type `demo-fearless-buyer` when asked), then remove the old copies:

```bash
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
npm run migrate:stores -- --project demo-fearless-buyer
npm run migrate:stores -- --project demo-fearless-buyer --delete-legacy
```

Stop the emulators with a single Ctrl-C (see below) so your new household is saved.

## Day-to-day development

Start the emulators and the app together:

```bash
npm run dev
```

- App: http://127.0.0.1:5173
- Emulator UI: http://127.0.0.1:4000

If you'd rather run them separately, use `npm run emulators` and `npm run dev:client` in two terminals.

### Your local data is kept between runs

Local data lives in `.firebase/emulator-data/`, which Git ignores. It's imported when the emulators start and exported when they shut down.

> **Please press Ctrl-C only once** and wait for "Export complete". A second Ctrl-C, a crash, or a force-quit skips the export, and anything changed during that session is lost.

To go back to an older snapshot, stop the emulators and replace `.firebase/emulator-data/` with a copy of the snapshot directory.

### Trying it on your phone

```bash
npm run dev:lan
```

This makes the app and the Auth and Firestore emulators reachable on your local network, using the same saved data. On a phone connected to the same Wi-Fi, open `http://<your computer's LAN IP>:5173`. The Emulator UI stays private to your computer.

The emulators have no access control, so anyone on the network could read or erase your local data. Please only use this on a network you trust, such as your home Wi-Fi. You may also need to allow Node and Java through your firewall.

## Checking your work

| Command                | What it does                                               |
| ---------------------- | ---------------------------------------------------------- |
| `npm run lint`         | ESLint                                                     |
| `npm run format:check` | Prettier check (`npm run format` fixes formatting)         |
| `npm run typecheck`    | Type-check `scripts/` and `tests/`                         |
| `npm run build`        | Type-check and production build                            |
| `npm test`             | Client unit and component tests (Vitest)                   |
| `npm run test:rules`   | Firestore security rules tests against temporary emulators |
| `npm run validate`     | All of the above, in order                                 |

GitHub Actions runs `npm run validate` on every pull request and on pushes to `main` (`.github/workflows/ci.yml`). Dependabot opens weekly dependency PRs: minor and patch updates grouped together, major updates one at a time.

`test:rules` starts its own temporary emulators and never touches your saved data. If the emulators are already running, run the rules tests against them instead:

```bash
./node_modules/.bin/vitest run --config vitest.emulator.config.ts
```

### A note on production builds

`client/src/lib/firebase.ts` deliberately refuses to start a production build that still points at a `demo-` project or has no Firebase API key. If you build without real `VITE_FIREBASE_*` values, the app code is dropped from the output. The build looks smaller than it really is, and the resulting app can't be deployed. For a representative build, set real values in `client/.env.local` (see below).

The service worker (offline app shell and update banner, via `vite-plugin-pwa`) exists only in production builds, not in `npm run dev`. To try it locally, run `npm run build` and then `npm run preview -w client`.

## How data flows

1. You sign in with Firebase Authentication. The security rules allow access only if your account is one of the household's two members.
2. `useStores` loads the household's stores, and `useStoreData` opens live listeners on the current store's sections, catalog, and active list. Every document is checked against a Zod schema before the screens see it.
3. Choosing, checking, or removing an item writes one entry of the list document. Firestore shows the change at once, saves it offline if needed, and syncs it in the background.
4. Store changes and **New list** run as transactions that need a connection. They check the store's shared revision so two people can't silently overwrite each other's layout edits.
5. The other member's listeners receive the change, and their screen updates without a refresh.

More detail is in [`docs/architecture.md`](docs/architecture.md), and the reasoning is in [`docs/decisions/`](docs/decisions/).

## Project layout

```text
client/                  React app (npm workspace)
  src/components/        Screens and UI pieces (Catalog, Grocery List, store manager)
  src/context/           Authentication context
  src/hooks/             Live store data, the current store, and connectivity
  src/lib/               Firebase setup and pure grocery helpers
  src/schemas/           Zod schemas for Firestore data
  src/services/          Firestore writes: plain list updates, transactions for catalog changes
data/catalogSeed.json    A versioned starter catalog (imported only with setup:production --seed)
docs/product.md          What the app does (v1 behavior)
docs/architecture.md     How it's built: data model, writes, sync, and offline
docs/decisions/          Short architecture decision records (ADRs)
docs/handoff.md          Current status, next steps, and the release checklist
scripts/setupLocal.ts    Creates the local accounts and household
scripts/setupProduction.ts  Creates the production household, its first store, and member accounts
scripts/migrateToStores.ts  One-time move of a pre-stores household into a store
tests/                   Firestore security rules tests
firestore.rules          Security rules
firebase.json            Hosting and emulator configuration
firebase.lan.json        Emulator configuration for phone testing
```

## Configuration

Client settings are read from `client/.env.local`. Use `client/.env.example` as a starting point. The defaults point at the local demo project and emulators, so you don't need this file for local development.

| Variable                      | Purpose                                                      |
| ----------------------------- | ------------------------------------------------------------ |
| `VITE_FIREBASE_API_KEY`       | Firebase web API key                                         |
| `VITE_FIREBASE_AUTH_DOMAIN`   | Firebase Auth domain                                         |
| `VITE_FIREBASE_PROJECT_ID`    | Firebase project ID (local projects must start with `demo-`) |
| `VITE_FIREBASE_APP_ID`        | Firebase web app ID                                          |
| `VITE_HOUSEHOLD_ID`           | Household document ID (default `home`)                       |
| `VITE_USE_FIREBASE_EMULATORS` | Use the local emulators during development (default `true`)  |

`.env*` files other than `.env.example` are ignored by Git. Please keep real project values and credentials out of commits.

## Deploying

Fearless Buyer runs at https://fearless-buyer.web.app (Firebase project `fearless-buyer`, set in `.firebaserc`). The steps below are how that project was set up. Follow them for a new project. For routine releases, only step 8 is needed (plus step 5 first if `firestore.rules` changed), followed by the release checklist in [`docs/handoff.md`](docs/handoff.md). Each step changes real infrastructure, so it's worth going through deliberately.

1. In the [Firebase console](https://console.firebase.google.com/), create a Firebase project and enable **Email/Password** sign-in.
2. Create a **Firestore database** in production mode, which denies all access until the rules are deployed. Its location can't be changed later, so pick one near you.
3. Register a **web app** in the project settings to get its configuration values.
4. Sign the CLI in with `./node_modules/.bin/firebase login`, and point it at the project by adding a `.firebaserc` with the project ID.
5. Deploy the security rules before any data exists:

   ```bash
   ./node_modules/.bin/firebase deploy --only firestore:rules
   ```

6. Create the two member accounts and the household with `npm run setup:production` (see [Production setup](#production-setup)).
7. Put the web app's settings in `client/.env.production.local` (Git-ignored). Vite reads it only for `npm run build`, so `npm run dev` keeps using the emulators. Avoid `client/.env.local` for real values; it also applies to `npm run dev`.
8. Build and deploy the app:

   ```bash
   npm run build
   ./node_modules/.bin/firebase deploy --only hosting
   ```

The real household starts with one store (Trader Joe's unless you pass `--store`) and an empty catalog unless you pass `--seed` to the setup script. Otherwise, add your store's sections and groceries in the app. Add more stores from the store name in the header.

### Production setup

`scripts/setupProduction.ts` creates the household for a real Firebase project. It uses the Firebase Admin SDK with [Application Default Credentials](https://cloud.google.com/docs/authentication/provide-credentials-adc): run `gcloud auth application-default login` and `gcloud auth application-default set-quota-project <project-id>` first. A service account key in `GOOGLE_APPLICATION_CREDENTIALS` also works. Keep it outside the repository, and delete both the file and the key (Google Cloud console → IAM & Admin → Service accounts → Keys) after setup. In a new project, the Admin SDK service account (`firebase-adminsdk-…`) may also need the **Cloud Datastore User** IAM role before it can write to Firestore.

```bash
npm run setup:production -- --project <project-id> --member <email> --member <email> [--seed] [--household home] [--store "Trader Joe's"]
```

The script:

- Shows what it will create and asks you to type the project ID before changing anything.
- Stops without changes if the household already exists, so it never overwrites data.
- Reuses an existing account for an email and leaves its password unchanged. Otherwise it creates the account without a password.
- Prints a one-time password-reset link for each new account so each person chooses their own password. Share each link privately; they expire and aren't saved.
- Creates the first store, named by `--store`, with its ID made from the name (`trader-joes`).
- With `--seed`, imports `data/catalogSeed.json` (sections and items in their saved order) in the same atomic write as the household.
- Refuses `demo-` projects, so it can't be pointed at local data by mistake.

To rehearse safely first, `npm run rehearse:production` runs the script against fresh, throwaway emulators (stop `npm run dev` first; both use the same ports). Type `demo-fearless-buyer-rehearsal` when asked. Nothing is saved when it finishes.

### Moving to stores (one time)

Households created before stores existed keep their sections, catalog, list, and ordering directly under the household. `scripts/migrateToStores.ts` copies them into `households/<household>/stores/trader-joes` with the same document IDs, in one atomic write, then checks the counts. It uses the same credentials as production setup, asks you to type the project ID, and stops without changes if the household already has stores.

The initial rollout used the sequence below, with nothing waiting to sync on either phone. This is historical guidance, not a checklist to repeat on the migrated production household. The temporary legacy-read rule was removed in #21; current rules deny all client reads and writes to the old paths. See [`docs/handoff.md`](docs/handoff.md) for deployment status.

1. Rehearse: `npm run rehearse:migration` builds a pre-stores household from the seed catalog on throwaway emulators, then copies and deletes it. Type `demo-fearless-buyer-rehearsal` when asked.
2. Deploy the transitional rules. Those rules allowed reads but rejected writes to the old paths, so an outdated phone could still display its list without saving changes the new app would not see. Current rules no longer provide that read-only transition.
3. Copy: `npm run migrate:stores -- --project <project-id>`. The old documents stay in place.
4. Build and deploy Hosting, then reload both phones from the update banner.
5. Once both phones run the new version: `npm run migrate:stores -- --project <project-id> --delete-legacy`. It deletes only after checking that every old item exists in the store.
6. Remove the temporary `legacy` match and deploy the rules again. The code removal is merged in #21; the production deploy is tracked in the handoff.

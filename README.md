# Fearless Buyer

A small, shared grocery list for a two-person household. Keep a catalog of the things you usually buy, arranged in the order you walk through each store. Pick what you need, then shop down a list that's already sorted for the trip.

Changes sync in real time, so you can both add to the list from home and check things off in the aisles.

This README is the maintainer's reference for local development, validation, and releases. It's a personal project for one household and isn't packaged for reuse.

## What it does

- **Catalog and Grocery List:** pick items from your reusable catalog, then check them off as you shop. **New list** clears the trip and keeps the catalog.
- **Stores:** each store has its own catalog, list, and layout. Arrange sections and items by dragging, or use the arrow buttons.
- **Two members, one household:** both accounts can shop and edit. Firestore security rules keep everyone else out.
- **Works with no signal:** installed to the home screen, it opens offline and syncs when you reconnect.

Full behavior is in [`docs/product.md`](docs/product.md).

## Built with

React 19, TypeScript (strict), Vite, Tailwind CSS v4, Radix UI, dnd-kit, Zod, Firebase Authentication, and Cloud Firestore, served by Firebase Hosting. There is no custom backend.

## Prerequisites

- **Node.js 24.19.0** (pinned in `.nvmrc`), e.g. via [nvm](https://github.com/nvm-sh/nvm).
- **npm 11.19.0** (pinned in `package.json`; the install command below uses it without changing your global npm).
- **Java 21 or newer** for the Firestore emulator (e.g. Homebrew's `openjdk@21`).

All other tooling, including the Firebase CLI, is a local dev dependency.

## Getting set up

From the repository root:

```bash
source "$HOME/.nvm/nvm.sh"
nvm use
npm exec --yes --package=npm@11.19.0 -- npm install
```

### Create a local household (first time only)

Local development uses the Firebase emulators only. Start them in one terminal:

```bash
npm run emulators
```

In a second terminal, create two local accounts and a household with two empty stores (Trader Joe's and Target):

```bash
npm run setup:local
```

The script prints two sign-in emails (`buyer1@example.test` and `buyer2@example.test`) with freshly generated passwords. The passwords aren't saved; record them before pressing Enter, or reset them later in the Emulator UI at http://127.0.0.1:4000. Running `setup:local` again leaves an existing household alone.

Stop the emulators with a single Ctrl-C (see below) so your new household is saved.

## Day-to-day development

Start the emulators and the app together:

```bash
npm run dev
```

- App: http://127.0.0.1:5173
- Emulator UI: http://127.0.0.1:4000

To run them separately, use `npm run emulators` and `npm run dev:client` in two terminals.

### Your local data is kept between runs

Local data lives in `.firebase/emulator-data/`, which Git ignores. It's imported when the emulators start and exported when they shut down.

> **Press Ctrl-C only once** and wait for "Export complete". A second Ctrl-C, a crash, or a force-quit skips the export, and anything changed during that session is lost.

To go back to an older snapshot, stop the emulators and replace `.firebase/emulator-data/` with a copy of the snapshot directory.

### Trying it on your phone

```bash
npm run dev:lan
```

This makes the app and the Auth and Firestore emulators reachable on your local network, using the same saved data. On a phone connected to the same Wi-Fi, open `http://<your computer's LAN IP>:5173`. The Emulator UI stays private to your computer.

The emulators have no access control, so anyone on the network could read or erase your local data. Use it only on a trusted network. Node and Java may need firewall access.

## Checking your work

| Command                | What it does                                               |
| ---------------------- | ---------------------------------------------------------- |
| `npm run lint`         | ESLint                                                     |
| `npm run format:check` | Prettier check (`npm run format` fixes formatting)         |
| `npm run typecheck`    | Type-check `scripts/` and `tests/`                         |
| `npm run build`        | Type-check and production build                            |
| `npm test`             | Client unit and component tests (Vitest)                   |
| `npm run test:rules`   | Firestore security rules tests against temporary emulators |
| `npm run validate`     | All of the above, in order (also run by CI)                |

`test:rules` starts its own temporary emulators and never touches your saved data. If the emulators are already running, run the rules tests against them instead:

```bash
./node_modules/.bin/vitest run --config vitest.emulator.config.ts
```

Production builds need real `VITE_FIREBASE_*` values; without them, `client/src/lib/firebase.ts` drops the app code and the output can't be deployed. The service worker exists only in production builds. To try it locally, run `npm run build` and then `npm run preview -w client`.

## How data flows

1. Sign-in uses Firebase Authentication; security rules admit only the household's two members.
2. `useStores` and `useStoreData` open live listeners on the current store, and Zod validates every document.
3. List changes are plain writes that work offline. Store changes and **New list** are revision-checked transactions that need a connection.
4. The other member's listeners pick up the change without a refresh.

More detail is in [`docs/architecture.md`](docs/architecture.md), and the reasoning is in [`docs/decisions/`](docs/decisions/).

## Project layout

```text
client/      React app (npm workspace)
data/        Starter catalog (imported only with setup:production --seed)
docs/        Product, architecture, ADRs, deploying, and handoff notes
scripts/     Local setup, production setup, and the stores migration
tests/       Firestore security rules tests
```

## Configuration

Client settings are read from `client/.env.local` (see `client/.env.example`). The defaults point at the local emulators, so you don't need this file for local development.

| Variable                      | Purpose                                                      |
| ----------------------------- | ------------------------------------------------------------ |
| `VITE_FIREBASE_API_KEY`       | Firebase web API key                                         |
| `VITE_FIREBASE_AUTH_DOMAIN`   | Firebase Auth domain                                         |
| `VITE_FIREBASE_PROJECT_ID`    | Firebase project ID (local projects must start with `demo-`) |
| `VITE_FIREBASE_APP_ID`        | Firebase web app ID                                          |
| `VITE_HOUSEHOLD_ID`           | Household document ID (default `home`)                       |
| `VITE_USE_FIREBASE_EMULATORS` | Use the local emulators during development (default `true`)  |

`.env*` files other than `.env.example` are ignored by Git. Keep real project values and credentials out of commits.

## Deploying

Fearless Buyer runs at https://fearless-buyer.web.app. With real values in `client/.env.production.local`, a routine release is:

```bash
npm run build
./node_modules/.bin/firebase deploy --only hosting
```

If `firestore.rules` changed, deploy them first with `./node_modules/.bin/firebase deploy --only firestore:rules`. Then work through the release checklist in [`docs/handoff.md`](docs/handoff.md).

Setting up a new Firebase project, production household setup, and the historical stores migration are in [`docs/deploying.md`](docs/deploying.md).

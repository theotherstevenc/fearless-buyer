# Fearless Buyer: deploying

Fearless Buyer runs at https://fearless-buyer.web.app (Firebase project `fearless-buyer`, set in `.firebaserc`). For routine releases, see the README. This file covers setting up a new Firebase project and the one-time move to stores.

## Setting up a new project

These steps are how the production project was set up. Each one changes real infrastructure, so it's worth going through deliberately.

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

## Production setup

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

## Releasing shopping trip timing

Deploy the updated Firestore rules before the new Hosting build. Existing
active lists do not need a migration. Once a list receives its first timing
write or is reset, older builds can no longer change its checkmarks or reset
it, so both shoppers should sync and reload from the update banner.

## Releasing item prices

Deploy the updated Firestore rules before the new Hosting build; older rules
reject a catalog item with `priceCents`. No migration is needed. An older build
drops an item's price when it renames or moves that item, so both shoppers
should reload from the update banner before setting prices.

## Moving to stores (historical)

Households created before stores existed keep their sections, catalog, list, and ordering directly under the household. `scripts/migrateToStores.ts` copies them into `households/<household>/stores/trader-joes` with the same document IDs, in one atomic write, then checks the counts. It uses the same credentials as production setup, asks you to type the project ID, and stops without changes if the household already has stores.

The initial rollout used the sequence below, with nothing waiting to sync on either phone. This is historical guidance, not a checklist to repeat on the migrated production household. The temporary legacy-read rule was removed in #21; current rules deny all client reads and writes to the old paths. See [`handoff.md`](handoff.md) for deployment status.

1. Rehearse: `npm run rehearse:migration` builds a pre-stores household from the seed catalog on throwaway emulators, then copies and deletes it. Type `demo-fearless-buyer-rehearsal` when asked.
2. Deploy the transitional rules. Those rules allowed reads but rejected writes to the old paths, so an outdated phone could still display its list without saving changes the new app would not see. Current rules no longer provide that read-only transition.
3. Copy: `npm run migrate:stores -- --project <project-id>`. The old documents stay in place.
4. Build and deploy Hosting, then reload both phones from the update banner.
5. Once both phones run the new version: `npm run migrate:stores -- --project <project-id> --delete-legacy`. It deletes only after checking that every old item exists in the store.
6. Remove the temporary `legacy` match and deploy the rules again. The code removal is merged in #21; the production deploy is tracked in the handoff.

### Migrating an old local household

If your local household was created before stores existed, the app shows "No stores yet". With the emulators running, move its data into a Trader Joe's store (type `demo-fearless-buyer` when asked), then remove the old copies:

```bash
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
npm run migrate:stores -- --project demo-fearless-buyer
npm run migrate:stores -- --project demo-fearless-buyer --delete-legacy
```

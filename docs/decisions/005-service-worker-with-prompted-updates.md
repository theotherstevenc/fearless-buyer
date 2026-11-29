# 005: A service worker caches the app shell; updates are prompted

**Status:** Accepted (2026-11-28). Supersedes the earlier "no service worker
yet" position.

## Context

The persistent Firestore cache made data available offline, but a cold start
with no signal still needed the network to load the page itself. That's common
at the back of a grocery store. An update that reloads on its own could also
interrupt a trip.

## Decision

Use `vite-plugin-pwa` (Workbox) with `registerType: 'prompt'`. It precaches the
built app shell and icons and serves `index.html` for navigations, except
Firebase's reserved `/__/` URLs. A web manifest makes the app installable.
`UpdatePrompt` shows a banner when a new version is waiting, and the app reloads
only when the user taps it.

## Consequences

- An installed app opens with no signal; data comes from the Firestore cache.
- Hosting serves `sw.js`, the manifest, and `index.html` as `no-cache` so new
  deploys are detected. Hashed `/assets/**` stay immutable.
- The service worker exists only in production builds. Test it with
  `npm run build` and `npm run preview -w client`, and on a phone after deploy.
- Cached data outlives sign-out unless it's cleared. `signOutOfDevice` clears it
  once every change has synced.

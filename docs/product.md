# Fearless Buyer: product behavior (v1)

A private, phone-first grocery app for one household (two members) and one
store. A reusable catalog follows the store's walking route. Choosing an item
moves it to the Grocery List for this trip; each trip starts empty.

This is the current v1 behavior. Why things work this way is recorded in
[`decisions/`](decisions/); how they are built is in
[`architecture.md`](architecture.md).

## Store order

- Groceries belong to named store sections, ordered as you walk the store.
  Labels like "Produce" are enough; aisle numbers are optional text in the name.
- Items use a custom order within their section, not alphabetical order.
  Catalog and Grocery List share the same section and item order.
- New sections go at the end of the route; new items go at the end of their
  section. The store manager refines both orders.
- Catalog and Grocery List have no section headings: each is one flat list,
  ordered by section, then item. The store manager shows every section,
  including empty ones, with headings so they stay editable.
- Sections and items keep permanent IDs, so the layout can be revised at any
  time without losing data. No retailer feed or aisle lookup is involved.

## Grocery List tab (first, opens by default)

- Shows the chosen items in store order, one row per catalog item.
- Checking an item dims it and marks it checked without moving it; unchecking
  restores it. Checking never changes order; reordering the catalog can.
- Remove is separate from checking. It returns the item to its place in the
  catalog.
- Only check and remove controls appear here; items are never edited from
  this tab.
- A footer shows "N of M in cart" and **New list**. New list asks for
  confirmation, then clears every selection and checkmark. The catalog and
  store order stay as they are. No list history is kept, and there is no
  automatic weekly reset.

## Catalog tab

- Shows the items that aren't on the Grocery List, in store order.
- Choosing an item adds it to the list (unchecked) and animates it out of the
  catalog. You stay on this tab, so several items can be chosen in a row.
  Focus moves to the next row, and the Grocery List count updates.
- The animation is the only selection feedback; there is no Undo. Remove on
  the Grocery List puts an item back.
- When everything is chosen, the catalog shows "You're all set. Happy
  shopping!"
- Catalog rows have no Edit action. Items are edited in the store manager.

## Adding items and managing the store

- The header **+** opens "Add item". It needs a name and a section. It saves to
  the catalog only; it doesn't add the item to the list.
- Both members can add, rename, move, reorder, and delete sections and items in
  the store manager.
- The store manager lists every item, including ones already on the Grocery
  List.
- Sections and items reorder by holding a row and dragging (a 300 ms hold, so
  touch scrolling still works), or with keyboard-accessible arrow buttons.
- Moving an item to another section, or adding one, uses a tap-to-choose
  section picker. It confirms with "✓ Moved" or "✓ Added", then closes.
- Empty sections can be deleted after confirmation. A section with items can't
  be deleted until its items are moved or deleted.
- Deleting an item asks for confirmation. It removes the item from the catalog
  and the current list for both members.

## Offline, sync, and sign-in

- Changes appear on both members' devices without refreshing.
- Once installed on the home screen, the app opens with no signal. Choosing,
  checking, and removing items work offline and sync on reconnect.
- Store management and New list need a connection. They are disabled while
  offline or connecting.
- Connection state lives in the header. Offline, the title reads "Offline Buyer"
  with "List changes will sync when you reconnect."; while connecting it reads
  "Connecting - showing saved data."
- If the server rejects a change, the app undoes it and shows a message
  explaining what happened and what to try next.
- If some saved data can't be read, a warning says some items are hidden and
  store management pauses until it's fixed. Shopping still works.
- When a new version is deployed, a banner offers to reload. The app never
  reloads on its own mid-trip.
- Sign-in is by email and password, with password reset. There is no sign-up
  screen; the two accounts are created by the household's setup script.
- Signing out asks for confirmation. If every change has synced, it also clears
  the household's data from the device. If not (or offline), it only signs out,
  so nothing is lost.

## Look and accessibility

- Warm grocer palette in light and dark mode, following the system setting.
  Text meets WCAG AA contrast. The header uses the Kalam display font.
- The header and tabs stay at the top and shrink while scrolling.
- Touch targets are at least 44×44 points. Focus is always visible. Tabs and
  checkboxes use the correct semantics, and completion isn't shown by color
  alone.
- Selection, focus, and announcements work without animation. Reduced motion
  skips the animations entirely.
- Inputs use 16px text so iOS Safari doesn't zoom on focus.

## Out of scope for v1

- Quantity controls. Each list entry still stores `quantity: 1`, so a v2
  control needs no data or rules change. A modal, an inline stepper, and a
  tap-to-open chip were tried and rejected as clunky.
- Catalog search. It was removed for now; the filter helper remains in
  `lib/groceries.ts` so it can return.
- Multiple stores or households, prices, brands, substitutions, imports, and
  shopping history.

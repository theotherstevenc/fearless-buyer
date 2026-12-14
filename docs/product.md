# Fearless Buyer: product behavior (v1)

A private, phone-first grocery app for one household (two members) and a
few stores, such as Trader Joe's and Target. Each store has a reusable catalog
that follows its walking route. Choosing an item moves it to that store's
Grocery List for this trip; each trip starts empty.

This is the current v1 behavior. Why things work this way is recorded in
[`decisions/`](decisions/); how they are built is in
[`architecture.md`](architecture.md).

## Stores

- The header shows the current store under the app name. Tapping it opens the
  Stores dialog, which lists every store; choosing one switches to it.
- Each store has its own sections, catalog, Grocery List, and store manager.
  The same product can exist in more than one store. Nothing is shared or
  combined across stores.
- The current store is remembered on each device, so the two members can shop
  at different stores. If the remembered store is gone, the app opens the
  first one.
- Switching stores works offline for stores already loaded.
- The Stores dialog can add and rename stores. A store can be deleted only
  after its sections are removed in its store manager, and the last store
  can't be deleted. These need a connection. A new store starts empty and
  becomes the current store.
- Stores are listed in the order they were added.

## Store order

- Groceries belong to named store sections, ordered as you walk the store.
  Labels like "Produce" are enough; aisle numbers are optional text in the name.
- Items use a custom order within their section, not alphabetical order.
  Catalog and Grocery List share the same section and item order. A store's
  catalog can instead be sorted A–Z (see below); the Grocery List always uses
  store order.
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
- A footer shows "N of M in cart" and **New list**. Once any listed item has
  a price, the footer also shows an estimated total, such as "Est. $23.40",
  that sums each price times its list quantity, checked or not. Unpriced items
  are left out and counted ("· 2 without a price"). New list asks for
  confirmation, then clears every selection and checkmark in the current
  store. The catalog and store order stay as they are. There is no automatic
  weekly reset.
- The first checkmark starts a shared timer for that store's list. When a
  checkmark finishes the list, **[Store name] Wrapped** pops up over the list
  with a playful, rounded take on the elapsed time, such as "a speedy 21 mins"
  or "just under 30 mins", plus a short note of encouragement that grows warmer
  on longer trips. Shoppers can close it or tap
  outside it; it returns the next time the
  list is finished. A single-item trip takes under a second. Removing an unchecked item does not
  finish the trip.
- Time between checks includes breaks, app closes, and store switches.
  **New list** discards unfinished timing. Adding or unchecking items after
  finishing does not change the first saved time.
- An offline finish shows a time right away that may change after sync.
  Completed trips save their start, finish, and duration for future reports;
  item contents are not archived and there is no in-app history screen.

## Catalog tab

- Shows the items that aren't on the Grocery List, in store order.
- Each store row in the Stores dialog has a sort icon for that store's
  catalog: a muted route icon for store order, or a highlighted A–Z icon when
  sorted alphabetically. Tapping it switches between the two.
  A–Z ignores case and reads numbers naturally ("Eggs 6" before "Eggs 12").
  The setting is remembered per store on each device, works offline, and is
  kept after signing out. It never changes the store's section or item order.
- Choosing an item adds it to the list (unchecked) and animates it out of the
  catalog. You stay on this tab, so several items can be chosen in a row.
  Focus moves to the next row, and the Grocery List count updates.
- The animation is the only selection feedback; there is no Undo. Remove on
  the Grocery List puts an item back.
- When everything is chosen, the catalog shows "You're all set. Happy
  shopping!"
- Catalog rows have no Edit action. Items are edited in the store manager.
- Long-pressing a catalog row sets that item's usual amount. The row turns
  into **− amount + · unit · ✓** at the same height; ✓ saves, and tapping the
  item name, Escape, or tapping elsewhere cancels. The row darkens while held
  (with a short vibration on Android) so the press is visible before the
  editor opens. Holding + or − keeps counting. After saving, the row is
  briefly highlighted and screen readers announce the new amount. Amounts are whole numbers with no maximum, in
  ct (count, the default), lb, or oz. The unit control shows the short form;
  its menu lists the full names. Keyboard and screen reader users reach the
  same editor through a "Set usual amount" button that appears on focus.
- The usual amount is shared by both members, kept per store, and remembered
  until changed. Setting it never adds the item; choosing the item adds it at
  that amount. Saving 1 (count) returns the item to the default.
- Amounts other than 1 (count) appear as a muted label, such as "×2" or
  "1 lb", on the catalog row and on the Grocery List row.

## Adding items and managing the store

- The header **+** opens "Add item". It needs a name and a section, and takes
  an optional price. It saves to the current store's catalog only; it doesn't
  add the item to the list. Enter moves from the name to the price, then to
  the section choices.
- Prices are optional and used only for the Grocery List estimate. A price is
  per unit of the item's usual amount: each for counts, per pound for lb, and
  per ounce for oz. Prices are dollars and cents from $0.00 to $9,999.99, kept
  per store, and shared by both members.
- In the store manager, each item row has a **$** button next to rename. It
  opens the price in place, and the button becomes a ✓ that saves, like
  rename. Enter or leaving the field also saves; Escape cancels. Clearing the
  field removes the price. Prices show only while editing; the **$** icon sits
  in a green-tinted, ringed circle when the item has a price.
- The store manager is titled with the store, e.g. "Trader Joe's, your route".
- Both members can add, rename, move, reorder, and delete sections and items,
  and set item prices, in the store manager.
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
- Store management, adding or changing stores, and New list need a
  connection. They are disabled while
  offline or connecting.
- Connection state lives in the header. Offline, the title reads "Offline Buyer"
  with "List changes will sync when you reconnect." below the store name; while
  connecting it reads "Connecting - showing saved data."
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
  so nothing is lost. Clearing the data also forgets the remembered store.

## Look and accessibility

- Warm grocer palette in light and dark mode, following the system setting.
  Text meets WCAG AA contrast. The header uses the Kalam display font.
- The header and tabs stay at the top and shrink while scrolling. Once the
  page scrolls, the full-width bar turns frosted with a faint brand tint, so
  content blurs as it passes beneath, with a thin divider at its edge.
- Touch targets are at least 44×44 points. Focus is always visible. Tabs and
  checkboxes use the correct semantics, and completion isn't shown by color
  alone.
- Selection, focus, and announcements work without animation. Reduced motion
  skips the animations entirely.
- Inputs use 16px text so iOS Safari doesn't zoom on focus.
- Dialogs stay above the on-screen keyboard. On phones they sit near the top
  of the screen, and the focused field stays in view.

## Out of scope for v1

- Changing an amount from the Grocery List. Amounts are set only in the
  catalog; remove the item and choose it again to change it.
- Fractional amounts (such as 1.5 lb) and units beyond count, lb, and oz.
- An always-visible quantity control. A modal, an inline stepper, and a
  tap-to-open chip were tried and rejected as clunky, which is why the amount
  editor is reached by long-press.
- Catalog search. It was removed for now; the filter helper remains in
  `lib/groceries.ts` so it can return.
- Multiple households, store reordering, a combined list across stores,
  brands, substitutions, imports, and a shopping history screen.
- Showing prices outside the store manager and the list estimate, sales or
  price history, tax, and currencies other than US dollars.

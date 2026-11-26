# Frontend

React 19 + TypeScript app in `frontend/`, built with Vite and styled with Tailwind CSS v4. It is a phone-first, single page with no router and no state library.

Related: [overview](overview.md) · [screen flow](../diagrams/screen-flow.md) · [split math](../diagrams/split-math.md) · [data model](../diagrams/data-model.md)

## Layout

```
src/
  App.tsx              current step, browser history, draft autosave, scanning
  types.ts             Split, Receipt, Item, Person, Assignment, TipSettings, ParsedReceipt
  screens/             Start, Review, People, Assign, TaxTip, Summary (+ props.ts)
  components/ui.tsx    TopBar (with progress), BottomBar, buttons, Avatar, MoneyInput, Banner, Toast, icons
  lib/
    api.ts             shrink photo, POST /api/parse, build a Split from the result
    split.ts           allocate + computeSplit (all the money math)
    money.ts           cents ↔ text
    storage.ts         recent list, draft, download/open .split.json, validateSplit
    util.ts            newId, copyText, dates, person colors, initials
  index.css            Tailwind theme tokens (colors, fonts)
public/                logo.svg, favicon.svg, home-screen icons, manifest.webmanifest
```

## State

`App.tsx` holds two pieces of state:
- `split: Split | null`, the outing being worked on (one or more receipts).
- `step`, which screen is showing.

Screens get the split plus `go(step)`, `back()`, `update(fn)` and `finish()`. Every edit goes through `update(s => newSplit)`. Splits are treated as immutable, and every total is recomputed from scratch with `computeSplit(split)` on each render. An outing is a few dozen items, so this is instant and there's no cached total to get out of sync.

**History.** `go` calls `history.pushState({step})`, and a `popstate` listener sets the step back. The phone's back gesture and the in-app back arrow both call `history.back()`.

**Draft.** On every change to `split` or `step`, `{split, step}` is written to `localStorage` (`billsplit.draft.v1`). On load, a draft with items shows as "Continue…" on Start. `finish()` (the Done button) clears it.

## Screens

| Step | Screen | Can continue when |
| --- | --- | --- |
| `start` | Scan (camera or upload), enter by hand, continue the draft, open saved | — |
| `review` | One section per receipt: edit items, qty, prices and that receipt's subtotal/tax/tip/total, with its own check banner, raw OCR text and Rescan. Add another receipt (photo, upload or by hand) at the bottom; scanning it happens on this screen | Every receipt has at least one item, and every item has a price |
| `people` | Add, rename and remove names. Suggestions come from past splits | At least one person ("Me" is there to start) |
| `assign` | Tap avatars per item, All/None, split by unit for qty > 1. Items grouped by receipt. Live subtotals across all receipts in the header | Always. Unassigned items are flagged, not blocked |
| `tip` | Per receipt: who paid (when there are 2+ people), tax amount, tip mode and percent. Overall totals | Always |
| `summary` | Who pays whom, then per-person shares with breakdowns by receipt, rename/date, Copy as text, Save split, Done | — |

Opening a saved split jumps straight to `summary`.

## Data model

All money is **integer cents**. `types.ts`:

- `Item { id, name, qty, priceCents | null, flag, assignment }`. `null` means the scanner couldn't read the price. The assignment lives on the item, so removing an item can't leave a stray assignment behind.
- `Person { id, name, color }`.
- `Assignment` is either `{ mode: 'whole', people[] }` (shared evenly) or `{ mode: 'units', units: people[][] }` (one list per unit, qty > 1 only).
- `TipSettings { mode: 'pre' | 'post' | 'fixed' | 'receipt', percent, fixedCents }`.
- `ReceiptTotals { subtotalCents, taxCents, tipCents, totalCents }`: what the receipt says.
- `Receipt { id, name, items, totals, tip, rawLines, paidBy }`: one paper receipt. Tax and tip belong to the receipt, because each place charges its own. `paidBy` is the person who paid it; empty or a removed person means the first person.
- `Split { version: 2, id, name, date, people, receipts }`: one outing. The people are shared by every receipt. This is exactly what gets saved to a file.

`receiptFromParsed` (in `api.ts`) builds a `Receipt` from the API response. Dollars become cents there and nowhere else. The tip mode starts as "On receipt" if a tip line was found, otherwise 20% before tax. `newSplit(receipt)` wraps the first receipt in a split, named after it, with "Me" as the first person.

## Split math (`lib/split.ts`)

**`allocate(total, weights)`** divides a whole number of cents in proportion to the weights so the parts sum exactly to `total`.
- Each part is first rounded down.
- The leftover cents go one each to the parts with the largest fractional remainders, with earlier entries winning ties.
- All-zero weights split evenly, and negative totals (discounts) work the same way mirrored.

**`computeReceipt(receipt, people)`** splits one receipt:
1. For each item, clean up its assignment (`normalizeAssignment`): drop removed people and fix the number of unit slots if qty changed.
2. **Whole mode:** `allocate(price, [1,1,…])` across the chosen people. **Units mode:** first `allocate(price)` across the units, then each unit across its people. Items or units with nobody go into an **unassigned** bucket.
3. Work out the tip:
   - `pre`: % of the items total.
   - `post`: % of items + tax.
   - `fixed`: the amount entered.
   - `receipt`: the printed tip.
4. Tax and tip are each `allocate`d with weights = each person's item subtotal, with the unassigned bucket as one more weight.
5. Each person's total = subtotal + tax share + tip share. The people plus the unassigned bucket always equal items + tax + tip.

The unassigned bucket carries its share of tax and tip too, so assigning those items later doesn't change anyone else's percentage.

**`computeSplit(split)`** runs `computeReceipt` on every receipt and adds up each person's shares. Splitting each receipt on its own is what keeps it fair: someone who had nothing at the bar pays none of the bar's tax or tip. Because every receipt's shares sum to that receipt exactly, the grand totals sum to the sum of the receipts exactly. The per-receipt results stay in `result.receipts` for the Summary breakdown.

**Settling up.** Each person's `paid` is the total of the receipts they paid for, and `net = paid − share`. `settle` matches the biggest debtor with the biggest creditor for `min(owed, owing)` until nobody is left, giving `result.transfers` (at most people − 1 payments). Unassigned items count against nobody, so their payer stays owed that amount; the Summary already warns about them.

`split.test.ts` covers the worked example from the design, which totals $104.07, plus a two-receipt outing.

## Saving (`lib/storage.ts`)

| What | Where | Key or file |
| --- | --- | --- |
| Draft in progress | `localStorage` | `billsplit.draft.v1` |
| Recent splits (last 20) | `localStorage` | `billsplit.recent.v1` |
| Saved file | Download | `<name>-<date>.split.json` (pretty-printed `Split`) |

- Every storage call is wrapped in try/catch. In private mode or with storage blocked, the app still works, but saving to a file is the only way to keep a split.
- **`validateSplit`** checks everything loaded from storage or a file, and fills in anything missing or malformed with safe defaults, so the app won't crash on an old or hand-edited file.
  - `version: 2` needs a `people` array and a non-empty `receipts` array.
  - `version: 1` files (one receipt, with `items`, `assignments`, `receipt` and `tip` on the split) are converted to version 2 with a single receipt, and each assignment moves onto its item. Old files and the old recent list keep opening.
  - The storage keys still end in `.v1`. They name the storage layout, not the file version, and old entries are migrated as they are read.
- "Save split" both downloads the file and adds it to the recent list. "Done" adds it to the recent list and returns to Start.

## Talking to the server (`lib/api.ts`)

`shrinkImage`:
1. Decode with `createImageBitmap(file, {imageOrientation: 'from-image'})`, falling back to `<img>`.
2. Draw it onto a canvas no larger than 2600 px.
3. Export a JPEG at 0.9 quality.

`scanReceipt` posts it as `image` to `/api/parse` and turns network or HTTP errors into plain-English messages shown on Start.

## Look and feel

- Colors are Tailwind theme tokens in `index.css`: accent `#1F6B3A` (dollar green), warnings in orange, success in a lighter green.
- The "Me" avatar is blue (`PERSON_COLORS[0]`) on purpose, so it stands out from the green UI.
- The logo is Benjy, a pixel hornbill, in `public/logo.svg`. The browser tab uses `favicon.svg`. All brand files in `public/` come from ink-studio (see Project Rules).
- Amounts use a monospace font with tabular figures so columns line up.
- Touch targets are at least 44 px.

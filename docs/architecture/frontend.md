# Frontend

React 19 + TypeScript app in `frontend/`, built with Vite and styled with Tailwind CSS v4. It is a phone-first, single page with no router and no state library.

Related: [overview](overview.md) · [screen flow](../diagrams/screen-flow.md) · [split math](../diagrams/split-math.md) · [data model](../diagrams/data-model.md)

## Layout

```
src/
  App.tsx              current step, browser history, draft autosave, scanning
  types.ts             Split, Item, Person, Assignment, TipSettings, ParsedReceipt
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
- `split: Split | null`, the receipt being worked on.
- `step`, which screen is showing.

Screens get the split plus `go(step)`, `back()`, `update(fn)` and `finish()`. Every edit goes through `update(s => newSplit)`. Splits are treated as immutable, and every total is recomputed from scratch with `computeSplit(split)` on each render. A receipt is a few dozen items, so this is instant and there's no cached total to get out of sync.

**History.** `go` calls `history.pushState({step})`, and a `popstate` listener sets the step back. The phone's back gesture and the in-app back arrow both call `history.back()`.

**Draft.** On every change to `split` or `step`, `{split, step}` is written to `localStorage` (`billsplit.draft.v1`). On load, a draft with items shows as "Continue…" on Start. `finish()` (the Done button) clears it.

## Screens

| Step | Screen | Can continue when |
| --- | --- | --- |
| `start` | Scan (camera or upload), enter by hand, continue the draft, open saved | — |
| `review` | Edit items, qty, prices and the receipt's subtotal/tax/tip/total. Shows the subtotal and total check banner and the raw OCR text | At least one item, and every item has a price |
| `people` | Add, rename and remove names. Suggestions come from past splits | At least one person ("Me" is there to start) |
| `assign` | Tap avatars per item, All/None, split by unit for qty > 1. Live subtotals in the header | Always. Unassigned items are flagged, not blocked |
| `tip` | Tax amount, tip mode and percent, totals | Always |
| `summary` | Per-person totals with breakdowns, rename/date, Copy as text, Save split, Done | — |

Opening a saved split jumps straight to `summary`.

## Data model

All money is **integer cents**. `types.ts`:

- `Item { id, name, qty, priceCents | null, flag }`. `null` means the scanner couldn't read the price.
- `Person { id, name, color }`.
- `Assignment` is either `{ mode: 'whole', people[] }` (shared evenly) or `{ mode: 'units', units: people[][] }` (one list per unit, qty > 1 only).
- `TipSettings { mode: 'pre' | 'post' | 'fixed' | 'receipt', percent, fixedCents }`.
- `ReceiptTotals { subtotalCents, taxCents, tipCents, totalCents }`: what the receipt says.
- `Split { version: 1, id, name, date, items, people, assignments, receipt, tip, rawLines }`. This is exactly what gets saved to a file.

`splitFromReceipt` (in `api.ts`) builds a `Split` from the API response. Dollars become cents. The tip mode starts as "On receipt" if a tip line was found, otherwise 20% before tax. "Me" is always the first person.

## Split math (`lib/split.ts`)

**`allocate(total, weights)`** divides a whole number of cents in proportion to the weights so the parts sum exactly to `total`.
- Each part is first rounded down.
- The leftover cents go one each to the parts with the largest fractional remainders, with earlier entries winning ties.
- All-zero weights split evenly, and negative totals (discounts) work the same way mirrored.

**`computeSplit(split)`:**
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

`split.test.ts` has 18 tests, including the worked example from the design, which totals $104.07.

## Saving (`lib/storage.ts`)

| What | Where | Key or file |
| --- | --- | --- |
| Draft in progress | `localStorage` | `billsplit.draft.v1` |
| Recent splits (last 20) | `localStorage` | `billsplit.recent.v1` |
| Saved file | Download | `<name>-<date>.split.json` (pretty-printed `Split`) |

- Every storage call is wrapped in try/catch. In private mode or with storage blocked, the app still works, but saving to a file is the only way to keep a split.
- **`validateSplit`** checks everything loaded from storage or a file. It requires `version: 1` and arrays of items and people, and fills in anything else that's missing or malformed with safe defaults. The app won't crash on an old or hand-edited file.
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
- The logo ("Halves", a toucan whose bill is snapped in two) is in `public/logo.svg`. `favicon.svg` is a simpler version for small sizes.
- Amounts use a monospace font with tabular figures so columns line up.
- Touch targets are at least 44 px.

# Split math

How `computeSplit` (in `frontend/src/lib/split.ts`) turns receipts into per-person totals. Every number is in whole cents.

Each receipt is split on its own by `computeReceipt`, then each person's shares are added up:

```mermaid
flowchart LR
  R1["Receipt 1<br/>computeReceipt"] --> P1["each person's share<br/>sums to receipt 1 exactly"]
  R2["Receipt 2<br/>computeReceipt"] --> P2["each person's share<br/>sums to receipt 2 exactly"]
  P1 & P2 --> T["each person's total = sum of their shares<br/>sum of totals = sum of receipts, exactly"]
```

Inside `computeReceipt`, for one receipt:

```mermaid
flowchart TD
  I["Each item<br/>priceCents"] --> N["normalizeAssignment<br/>drop removed people, fix unit slots"]
  N --> W{"mode"}
  W -- "whole" --> WA["allocate(price) evenly<br/>across chosen people"]
  W -- "units (qty > 1)" --> UA["allocate(price) across units,<br/>then each unit across its people"]
  WA --> E{"anyone chosen?"}
  UA --> E
  E -- yes --> PS["add to each person's subtotal"]
  E -- no --> UB["add to the unassigned bucket"]

  PS --> IT["items total"]
  UB --> IT
  IT --> TIP{"tip mode"}
  TIP -- "% before tax" --> T1["items × %"]
  TIP -- "% after tax" --> T2["(items + tax) × %"]
  TIP -- "fixed" --> T3["amount entered"]
  TIP -- "on receipt" --> T4["printed tip"]

  T1 & T2 & T3 & T4 --> AL["allocate tax and tip<br/>weights = each person's subtotal<br/>+ unassigned bucket"]
  PS --> AL
  UB --> AL
  AL --> OUT["each person: subtotal + tax share + tip share<br/>sum of all = items + tax + tip, exactly"]
```

## Who pays whom

After the shares, `computeSplit` works out the payments that settle everyone (`settle`):

```mermaid
flowchart LR
  P["paid = totals of the receipts<br/>this person paid for"] --> N["net = paid − share<br/>positive: gets money back<br/>negative: owes"]
  N --> S["sort who owes and who is owed,<br/>biggest first"]
  S --> M["biggest debtor pays biggest creditor<br/>min(owes, is owed)"]
  M --> R{"anyone left?"}
  R -- yes --> M
  R -- no --> T["transfers: at most people − 1"]
```

Each payment clears at least one person, which is why there are never more than people − 1 payments. Unassigned items count against nobody, so whoever paid for them stays owed that amount until they are assigned.

## `allocate`: dividing cents so they always add up

```mermaid
flowchart LR
  A["total cents<br/>+ weights"] --> B["exact share = total × weight ÷ sum"]
  B --> C["round each share down"]
  C --> D["leftover = total − sum of rounded"]
  D --> E["give 1¢ each to the largest<br/>fractional remainders<br/>(ties: earlier first)"]
  E --> F["parts sum to total"]
```

Example: $1.00 split three ways → 33.33… each → 33, 33, 33 with 1¢ left over → **34, 33, 33**.

## Worked example (from the tests)

Four people, $80.75 of food, $7.17 tax, 20% tip before tax ($16.15).

| | Items | Tax share | Tip share | Total |
| --- | ---: | ---: | ---: | ---: |
| Me | 28.25 | 2.51 | 5.65 | **36.41** |
| Alex | 26.50 | 2.35 | 5.30 | **34.15** |
| Sam | 9.75 | 0.87 | 1.95 | **12.57** |
| Jordan | 16.25 | 1.44 | 3.25 | **20.94** |
| **Bill** | 80.75 | 7.17 | 16.15 | **104.07** |

- Me had 35% of the food (28.25 ÷ 80.75), so Me pays 35% of the tax and tip.
- Shared guacamole ($9.00, 4 ways) is $2.25 each.
- The three margaritas ($33.00) were split by unit at $11.00 each.

## Two receipts (from the user guide)

The same four go on to a bar: $22.99 of items, $1.98 tax, 20% tip before tax ($4.60), total $29.57. Alex and Jordan split the IPAs ($14.00); everyone shares the fries ($8.99).

| | Taqueria | Bar | Total |
| --- | ---: | ---: | ---: |
| Me | 36.41 | 2.89 | **39.30** |
| Alex | 34.15 | 11.90 | **46.05** |
| Sam | 12.57 | 2.89 | **15.46** |
| Jordan | 20.94 | 11.89 | **32.83** |
| **Bill** | 104.07 | 29.57 | **133.64** |

- The bar's tax and tip follow the bar's items only. Sam had only fries there, so Sam's share of the bar's tip is 45¢, not a share of the whole night's tip.
- The fries split four ways leave one odd cent ($8.99 → 2.25, 2.25, 2.25, 2.24), so Alex and Jordan's bar totals differ by 1¢.

If Me paid the taqueria and Alex paid the bar:

| | Paid | Share | Net |
| --- | ---: | ---: | ---: |
| Me | 104.07 | 39.30 | +64.77 |
| Alex | 29.57 | 46.05 | −16.48 |
| Sam | 0 | 15.46 | −15.46 |
| Jordan | 0 | 32.83 | −32.83 |

Payments, biggest first: Jordan pays Me $32.83, Alex pays Me $16.48, Sam pays Me $15.46.

# Split math

How `computeSplit` (in `frontend/src/lib/split.ts`) turns items and assignments into per-person totals. Every number is in whole cents.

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

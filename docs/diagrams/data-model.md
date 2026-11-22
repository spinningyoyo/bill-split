# Data model

The `Split` is the one object the app works on: one outing, with the people and every receipt from it. It is kept in the browser while you edit, and it's exactly what a `.split.json` file contains. Defined in `frontend/src/types.ts`. All money fields are integer cents.

```mermaid
classDiagram
  direction LR

  class Split {
    version: 2
    id: string
    name: string
    date: YYYY-MM-DD
  }

  class Receipt {
    id: string
    name: string
    paidBy: person id
    rawLines: string[]
  }

  class Item {
    id: string
    name: string
    qty: number
    priceCents: number | null
    flag: null | low_confidence | no_price
  }

  class Person {
    id: string
    name: string
    color: hex
  }

  class Assignment {
    <<union>>
    whole: people[] — shared evenly
    units: people[][] — one list per unit
  }

  class ReceiptTotals {
    subtotalCents: number | null
    taxCents: number
    tipCents: number | null
    totalCents: number | null
  }

  class TipSettings {
    mode: pre | post | fixed | receipt
    percent: number
    fixedCents: number
  }

  Split "1" *-- "1..*" Person : people
  Split "1" *-- "1..*" Receipt : receipts
  Receipt "1" *-- "*" Item : items
  Receipt "1" *-- "1" ReceiptTotals : totals
  Receipt "1" *-- "1" TipSettings : tip
  Item "1" *-- "1" Assignment : assignment
  Assignment ..> Person : by id
  Receipt ..> Person : paidBy
```

## The server's response

`POST /api/parse` returns a different, simpler shape in **dollars**. `receiptFromParsed` converts it to a `Receipt`. The first receipt starts a new `Split` (named after it, with "Me" as the first person); later ones are appended to `receipts`:

```mermaid
flowchart LR
  subgraph API["ParsedReceipt (dollars)"]
    m[merchant]
    it["items[]: name, qty, price,<br/>unit_price, confidence, flag, raw"]
    t["subtotal, tax, tip, total"]
    ln[lines]
  end
  subgraph S["Receipt (cents)"]
    nm[name]
    si["items[]: id, name, qty,<br/>priceCents, flag,<br/>assignment: nobody yet"]
    rc[totals]
    tp["tip: on receipt if a tip<br/>was found, else 20% pre-tax"]
    rl[rawLines]
  end
  m --> nm
  it --> si
  t --> rc
  t --> tp
  ln --> rl
```

Notes:
- An item with an empty `assignment` is unassigned.
- `paidBy` is empty for a new receipt. Empty, or the id of someone since removed, means the first person paid.
- People removed after assigning are ignored when totals are computed (and stripped from every item's assignment when removed on the People screen).
- Loading a file or a stored split runs `validateSplit`, which fills in missing fields with defaults. Version 1 files (a single receipt stored inline, with assignments keyed by item id) are converted to version 2 with one receipt. It rejects files without a `people` array, and version 2 files without at least one receipt.

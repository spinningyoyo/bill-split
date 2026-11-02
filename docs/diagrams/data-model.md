# Data model

The `Split` is the one object the app works on. It is kept in the browser while you edit, and it's exactly what a `.split.json` file contains. Defined in `frontend/src/types.ts`. All money fields are integer cents.

```mermaid
classDiagram
  direction LR

  class Split {
    version: 1
    id: string
    name: string
    date: YYYY-MM-DD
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

  Split "1" *-- "*" Item : items
  Split "1" *-- "1..*" Person : people
  Split "1" *-- "*" Assignment : assignments by item id
  Split "1" *-- "1" ReceiptTotals : receipt
  Split "1" *-- "1" TipSettings : tip
  Assignment ..> Item : for
  Assignment ..> Person : by id
```

## The server's response

`POST /api/parse` returns a different, simpler shape in **dollars**. `splitFromReceipt` converts it to a `Split`:

```mermaid
flowchart LR
  subgraph API["ParsedReceipt (dollars)"]
    m[merchant]
    it["items[]: name, qty, price,<br/>unit_price, confidence, flag, raw"]
    t["subtotal, tax, tip, total"]
    ln[lines]
  end
  subgraph S["Split (cents)"]
    nm[name]
    si["items[]: id, name, qty,<br/>priceCents, flag"]
    rc[receipt]
    tp["tip: on receipt if a tip<br/>was found, else 20% pre-tax"]
    rl[rawLines]
    pp["people: [Me]"]
  end
  m --> nm
  it --> si
  t --> rc
  t --> tp
  ln --> rl
```

Notes:
- `assignments` is keyed by item id. Items with no entry are unassigned.
- People removed after assigning are ignored when totals are computed (and stripped from assignments when removed on the People screen).
- Loading a file or a stored split runs `validateSplit`, which fills in missing fields with defaults. It rejects only files without `version: 1` and arrays of items and people.

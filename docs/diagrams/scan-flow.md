# Scan flow

From tapping "Take photo" to the Review screen.

```mermaid
sequenceDiagram
  autonumber
  actor You
  participant B as Browser (api.ts)
  participant S as Server (main.py)
  participant O as ocr.py
  participant P as parser.py

  You->>B: Take photo / Upload an image
  B->>B: shrinkImage: apply rotation, ≤2600 px, JPEG 0.9
  B->>S: POST /api/parse (multipart "image")
  alt over 20 MB
    S-->>B: 413
  else not an image
    S->>O: decode
    O-->>S: ImageError
    S-->>B: 400
  else ok
    S->>O: decode → preprocess (resize only)
    S->>O: read_words (RapidOCR, one at a time)
    O-->>S: word boxes + confidence
    S->>P: parse_words
    P->>P: group_lines (straighten tilt, join into lines)
    P->>P: per line: split_price → classify → items / totals
    P-->>S: ParsedReceipt
    S-->>B: 200 JSON (dollars)
  end
  B->>B: receiptFromParsed: dollars → cents, pick tip mode<br/>(first receipt: newSplit adds "Me"; later ones join the split)
  B->>You: Review screen (flagged lines highlighted)
```

## How the parser treats each line

```mermaid
flowchart TD
  L["OCR line"] --> SP["split_price<br/>name + price?"]
  SP --> C{"classify"}
  C -- "subtotal / tax / tip / total" --> SUM["record amount<br/>switch to summary mode"]
  C -- "skip<br/>(payment, tip suggestions)" --> X["ignore"]
  C -- "item / discount" --> M{"in summary mode?"}
  M -- yes --> X
  M -- no --> HP{"has a price?"}
  HP -- "no, before any item" --> MER["first one = merchant"]
  HP -- "no, looks like a modifier<br/>(-, +, ADD, NO…)" --> X
  HP -- no --> PEND["hold as pending name"]
  HP -- "yes, but no letters" --> JOIN["price for pending name"]
  HP -- "yes, price 0" --> X
  HP -- yes --> ITEM["item<br/>(discount → negative)"]
  PEND -- "next line isn't a bare price" --> NP["item flagged no_price"]
  JOIN --> ITEM
  ITEM --> Q["parse_quantity + tidy name<br/>flag low_confidence if conf < 0.85"]
```

After the last line:
- If there's no subtotal but items + tax (+ tip) equals the total, the item sum is used as the subtotal.
- If the priced items equal the subtotal, the leftover `no_price` lines are removed as noise.

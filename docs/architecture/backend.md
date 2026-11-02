# Backend

Python 3.13 package in `backend/`, managed with uv. Three modules:

| Module | Job |
| --- | --- |
| `main.py` | FastAPI app: the API, serving the built frontend, the `bill-split` command |
| `ocr.py` | Decode and resize the image, run RapidOCR, return word boxes |
| `parser.py` | Pure functions: word boxes → lines → structured receipt |

Related: [overview](overview.md) · [scan flow diagram](../diagrams/scan-flow.md)

## Running

- `make serve` builds the frontend, then runs `uv run bill-split`. That binds `0.0.0.0:8000` and prints the localhost and LAN addresses. `--host` and `--port` override the defaults.
- `make dev` runs uvicorn with `--reload` on :8000 and `BILL_SPLIT_FRONTEND=/dev/null`, so it serves only the API. Vite serves the frontend on :5173 and proxies `/api`.

Environment variables:

| Variable | Effect |
| --- | --- |
| `BILL_SPLIT_FRONTEND` | Folder of built frontend files to serve at `/`. Default `frontend/dist`. If the folder doesn't exist, only the API is served. |
| `BILL_SPLIT_SKIP_WARMUP=1` | Skip loading the OCR models at startup (used by tests) |

## API

### `GET /api/health`
Returns `{"ok": true}`.

### `POST /api/parse`
Multipart form with one field, `image`.

| Response | When |
| --- | --- |
| 200 + receipt JSON | Always when the image decodes, even if nothing was found (`items` is then empty) |
| 400 | Not an image OpenCV can decode |
| 413 | Over 20 MB |

```json
{
  "merchant": "Luna Taqueria",
  "items": [
    { "name": "Carnitas Tacos", "qty": 2, "price": 15.0, "unit_price": null,
      "confidence": 0.99, "flag": null, "raw": "2 Carnitas Tacos 15.00" }
  ],
  "subtotal": 80.75, "tax": 7.17, "tip": null, "total": 87.92,
  "lines": ["LUNA TAQUERIA", "..."]
}
```

Amounts are dollars as floats here. The browser converts them to integer cents straight away. `flag` is `null`, `"low_confidence"` or `"no_price"`. `lines` is the raw text the OCR read, shown on the Review screen under "What the scanner read".

The endpoint is a plain `def`, so FastAPI runs it in a worker thread and OCR doesn't block the server.

## OCR (`ocr.py`)

1. **`decode`**: `cv2.imdecode`. Raises `ImageError` (→ 400) if it can't decode.
2. **`preprocess`**: shrink so the longest side is at most 2600 px. Nothing else; see the CLAHE note in the [overview](overview.md#key-decisions).
3. **`read_words`**: run RapidOCR and return `Word(text, confidence, box)`, where `box` is four corner points. A module-level lock allows one OCR run at a time. The engine is created lazily on first use.
4. **`warm_up`**: called at startup. It reads a tiny generated image saying "TOTAL 1.00", so the models are loaded before the first real scan. Real text is used because a blank image makes RapidOCR log a warning.

## Parser (`parser.py`)

The parser is pure and does no I/O. Tests build `Word` or `Line` lists by hand.

### Words → lines (`group_lines`)

- Work out the receipt's tilt from the median slope of wide word boxes.
- Rotate every box centre by that angle so tilted lines become horizontal.
- Sort by height on the page. Join words whose centres are within half the median box height into one line, ordered left to right.
- A line's confidence is the lowest confidence of its words.

### Line → name + price (`split_price`)

- The price is the last token when it looks like money: `12.50`, `$12.50`, `1,234.56`, `12,50` (OCR read the point as a comma), `(3.00)` or `3.00-` (negative).
- A trailing tax-flag letter is dropped first: `13.25 T` → `13.25`.
- If the last token isn't a price, the parser tries joining the last two tokens, since OCR splits prices like `15 .00`.
- Common OCR digit mix-ups are fixed only inside price tokens: O→0, l/I/|→1, S→5, B→8, Z→2.

### Line kind (`classify`)

The rules are checked in this order:

| Kind | Matches | Notes |
| --- | --- | --- |
| subtotal | SUBTOTAL, SUBTTL, NET TOTAL, ITEM TOTAL… | |
| skip | "suggested", "guide", or starting with `18%` etc. | Printed tip suggestions |
| tip | TIP, GRATUITY, AUTO GRAT, SERVICE CHARGE… | |
| tax | a line containing the word TAX, at most 5 words long | Several tax lines are added together, unless one says TOTAL ("Total Tax"): that one is used as the tax |
| total | TOTAL, AMOUNT DUE, BALANCE DUE… | |
| skip | VISA, CASH, CHANGE, AUTH, CARD… | Payment lines |
| discount | DISCOUNT, COUPON, PROMO, COMP, OFF | The price is made negative |
| item | anything else | |

### Assembling the receipt (`parse_lines`)

- Lines before the first item that have no price and at least 3 letters: the first one becomes the merchant name.
- An item name with no price, followed by a line that is only a price: the two are joined into one item.
- A priced line with price 0 is skipped (free modifiers such as "No onion 0.00").
- Unpriced lines that start like modifiers (`-`, `+`, `ADD`, `NO`, `W/`…) are ignored.
- Other unpriced names are kept as `no_price` items rather than dropped.
- The first subtotal, tip, total or tax line switches to **summary mode**. After that, no more items are collected.
- **Quantity** (`parse_quantity`) comes from `3 @ 11.00`, `2 Tacos`, `2x Tacos` or `Tacos x2`. A number followed by a unit word is not a quantity, so "12 oz Steak" stays one item.
- **Names** (`_nice_name`) are cleaned: leading SKU codes, dot leaders, stray punctuation and trailing number fragments from a garbled price are removed. ALL-CAPS names become Title Case.
- **Flags** (`_make_item`):
  - Price unreadable but `qty @ unit` survived: price = qty × unit and the item is flagged `low_confidence`.
  - No price at all: flagged `no_price`.
  - Line confidence below 0.85: flagged `low_confidence`.
- **Afterwards:**
  - If there's no subtotal but items + tax (+ tip) equals the total, the item sum is used as the subtotal.
  - If the priced items already equal the subtotal, the leftover `no_price` lines were headers or noise, so they're removed.

## Tests

`backend/tests/`:
- `test_parser.py`: parser rules on hand-made lines (52 cases with parametrization).
- `test_api.py`: the real OCR on a generated, rotated, noisy JPEG receipt, a non-image upload (400) and the health check.

To fix a receipt that parses badly:
1. Copy "What the scanner read" from the Review screen into a new test in `test_parser.py`.
2. Adjust `parser.py` until the new test passes.
3. Run `make test`.

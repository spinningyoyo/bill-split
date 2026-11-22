# Architecture overview

Bill Split turns photos of restaurant receipts into per-person totals. One outing can have several receipts (dinner, then drinks), and each person gets one total. It is a single-user app that runs on a laptop at home and is used from a phone on the same Wi-Fi.

Related: [backend](backend.md) · [frontend](frontend.md) · [diagrams](../diagrams/)

## What runs where

| Piece | Runs on | Job |
| --- | --- | --- |
| Browser app (React) | Phone or laptop browser | Every screen, all the split math, saving and loading |
| Python server (FastAPI) | Laptop, port 8000 | Serves the browser app's files and reads receipt photos (`POST /api/parse`) |
| OCR models (RapidOCR on ONNX Runtime) | Inside the Python server | Find and read the text in a photo |

The server does one thing the browser can't do well, which is reading the photo. Everything else happens in the browser, so the server keeps no state between requests.

See [system diagram](../diagrams/system.md).

## How a receipt flows through

1. **Photo.** The phone takes or picks a photo. The browser re-encodes it as a JPEG no larger than 2600 px. This keeps the upload small, applies the phone's rotation and turns HEIC into something OpenCV can read.
2. **Read.** The server decodes the image, runs OCR to get word boxes and groups them into lines. The parser then turns those lines into items, subtotal, tax, tip and total, and flags lines it wasn't sure about.
3. **Review.** The browser converts the result to whole cents and shows it for editing. A banner compares the items against the printed subtotal, and subtotal + tax (+ tip) against the printed total, so a missed line or misread tax is obvious.
4. **Split.** You can add more receipts, then add people once and tap who had what. The browser splits each receipt on its own (its tax and tip are divided in proportion to what each person ordered there) and adds up each person's shares.
5. **Save.** The finished split is kept in the browser (the last 20) and can also be downloaded as a `.split.json` file. The photo is thrown away after step 2.

See [scan flow](../diagrams/scan-flow.md), [screen flow](../diagrams/screen-flow.md) and [split math](../diagrams/split-math.md).

## Key decisions

**Local OCR, not an AI service.** Receipts never leave the house, it costs nothing per scan and it works without internet once installed (the first run downloads the OCR models). Fonts are bundled with the app too, so the page never calls out to a font service. The cost is weaker reading of crumpled or faded receipts, which the Review screen exists to catch. The OCR engine sits behind one function (`read_words` in `ocr.py`), so it could be swapped later.

**No database.** The app holds one outing at a time. Saved splits live in browser storage and in files you download. You have nothing to back up or migrate. The trade-off is that a split saved on the phone isn't on the laptop unless you move the file.

**Math in the browser, in whole cents.** Every amount is an integer number of cents from the moment the scan result arrives. This avoids floating-point drift such as $0.1 + $0.2 ≠ $0.3. Rounding is done once, with the largest-remainder method, so the shares always add up to the bill exactly. Because the math runs in the browser, edits update the totals instantly with no server round trip.

**Parser kept pure.** `parser.py` has no image or OCR code. It takes word boxes and returns a receipt, so every parsing rule can be tested with hand-made input, and a misread receipt can become a test case by pasting its "What the scanner read" text.

**No contrast boosting before OCR.** CLAHE was tried. On phone JPEGs it amplified compression noise enough to turn "33.00" into "3..0". The image is only resized.

**Plain http on the home network.** The phone talks to the laptop by IP address, so there's no HTTPS certificate. Browsers turn off some APIs on non-secure pages, which leads to two workarounds:
- IDs come from `Math.random` + time instead of `crypto.randomUUID` (`lib/util.ts`, `newId`).
- "Copy as text" falls back to a hidden textarea when `navigator.clipboard` isn't available (`copyText`).

**Browser history for steps.** Each step is pushed onto browser history, so the phone's back gesture moves to the previous screen instead of leaving the app.

**Work in progress survives a refresh.** The split being edited is saved to browser storage on every change and offered as "Continue…" on the Start screen.

## Limits

- US receipts only: dollar amounts, US labels (Subtotal, Tax, Tip, Gratuity, Total).
- One outing at a time (any number of receipts), and no running balances between people across outings.
- One scan at a time (OCR is behind a lock). That's fine for one person.
- Not tested against a wide range of real receipts yet. Expect to fix some parser rules as real receipts come in.

## Tech stack

| Area | Choice |
| --- | --- |
| Backend | Python 3.13, uv, FastAPI, uvicorn, OpenCV (headless), RapidOCR + ONNX Runtime |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4 |
| Tests | pytest (+ httpx test client), Vitest, `tsc --noEmit` |
| Build/run | `Makefile`: `install`, `build`, `serve`, `dev`, `test` |

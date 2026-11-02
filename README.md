# Bill Split

A fresh take on Splitwise without the bloat.

Snap a photo of a restaurant receipt, fix anything the scanner misread, tap who had what, and get each person's share with tax and tip split fairly.

Single user, runs on your own computer, no accounts and no database. Receipts are read with on-device OCR, so nothing leaves your network.

## Run it at home

Needs [uv](https://docs.astral.sh/uv/) and Node 20.19+ (or 22.12+).

```sh
make install   # first time only
make serve
```

Open the **"On your phone"** address it prints in your phone's browser while on the same Wi-Fi. The [user guide](docs/user-guide.md) covers the rest.

The server has no login, so run it only on a network you trust, like your home Wi-Fi.

## Docs

| | |
| --- | --- |
| [User guide](docs/user-guide.md) | Setup, each screen, saving, troubleshooting |
| [Architecture overview](docs/architecture/overview.md) | What runs where, how a receipt flows through, key decisions |
| [Backend](docs/architecture/backend.md) | API, OCR, parser rules |
| [Frontend](docs/architecture/frontend.md) | Screens, state, split math, saving |
| [Diagrams](docs/diagrams/) | [System](docs/diagrams/system.md) · [Scan flow](docs/diagrams/scan-flow.md) · [Screen flow](docs/diagrams/screen-flow.md) · [Split math](docs/diagrams/split-math.md) · [Data model](docs/diagrams/data-model.md) |

## Layout

```
backend/                 Python 3.13, FastAPI, managed with uv
  src/bill_split_backend/
    parser.py            OCR words → receipt (pure, heavily tested)
    ocr.py               image resize + RapidOCR
    main.py              POST /api/parse, serves frontend/dist
  tests/
frontend/                React + TypeScript + Vite + Tailwind
  src/lib/split.ts       split math
  src/screens/           Start → Review → People → Assign → Tax & tip → Summary
scripts/capture_guide.py regenerates docs/images/ (make screenshots)
docs/                    user guide, architecture, diagrams
```

## Development

```sh
make dev    # API on :8000 with reload, Vite on :5173 with hot reload (also reachable from your phone)
make test   # pytest + vitest + type check
make screenshots   # re-take the user guide's screenshots and GIF (needs Chrome)
```

## License

[MIT](LICENSE)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to make changes, [AGENTS.md](AGENTS.md) for the rules coding agents follow, and [CHANGELOG.md](CHANGELOG.md) for what changed.

To improve parsing for a receipt it gets wrong: copy the "What the scanner read" text from the Review screen into a new test in `backend/tests/test_parser.py`, then adjust `parser.py`.

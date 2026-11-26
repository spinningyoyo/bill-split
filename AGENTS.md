# Development Rules

Rules for coding agents (and people) working in this repo.

Bill Split is a small single-user web app: receipt photos from one outing go in, one total per person with tax and tip comes out. It runs on a laptop at home and is used from a phone on the same Wi-Fi. Read [docs/architecture/overview.md](docs/architecture/overview.md) before larger changes.

## Working With the User

- Before building a feature or design change, restate your reading of the request and wait for a go.
- Explain each proposal by what the user gains or loses, in plain terms, before the mechanism.
- When the user asks a question, answer it first before making edits or running implementation commands.
- When responding to user feedback or an analysis, explicitly say whether you agree or disagree before saying what you changed.

## Conversational Style

- Keep answers short and concise.
- No emojis in commits, code, or docs.
- No fluff or cheerful filler text.
- Technical prose only, be direct.
- Use concise, clear, simple language. Define unavoidable jargon before using it.
- Explain non-trivial designs and problems as: problem, concrete example or short trace, then solution. State why the solution is necessary and distinguish it from optional complexity.
- Prefer concrete behavior and small illustrations over abstract summaries, dense terminology, or unexplained lists of changes.

## Project Rules

These are decisions already made. Ask before changing any of them.

- **Scope:** one user, one outing at a time (any number of receipts, the same people), US receipts. No accounts, no database, no ledger or running balances across outings.
- **Privacy:** OCR runs locally (RapidOCR). No AI or cloud OCR services. The receipt photo is never stored, on the server or in the browser.
- **Money:** integer cents everywhere in the frontend. Convert dollars to cents once, in `receiptFromParsed`. Divide money only with `allocate` in `frontend/src/lib/split.ts` so shares always sum to the bill exactly.
- **Parser:** `backend/src/bill_split_backend/parser.py` stays pure: no image, OCR, or I/O code. Every parsing rule is testable with hand-made `Word`/`Line` lists.
- **No contrast boosting before OCR.** CLAHE turned "33.00" into "3..0" on phone JPEGs. See the docstring on `preprocess` in `ocr.py`.
- **Plain http on the LAN:** `crypto.randomUUID` and `navigator.clipboard` are unavailable. Use `newId` and `copyText` from `frontend/src/lib/util.ts`.
- **Browser storage can fail** (private mode, blocked site data). Every `localStorage` access goes through the guarded helpers in `frontend/src/lib/storage.ts`.
- **Saved files:** anything read from storage or a `.split.json` file goes through `validateSplit`. When changing the `Split` shape, keep old files loading or bump `version` with a migration.
- **Look:** colors come from the theme tokens in `frontend/src/index.css` (accent `#1F6B3A`). The "Me" avatar stays blue. Touch targets at least 44 px.
- **Python packages:** use uv (`uv add`, `uv run`). Never pip.
- **Brand files:** the logo, favicons and home-screen icons in `frontend/public/` come from ink-studio. `ink.toml` lists them and `ink.sha256` records their content. Never edit them here; change the art in ink-studio and export it. `make test` fails when a file differs from `ink.sha256`.

## Code Quality

- Read files in full before wide-ranging changes, before editing files you have not fully inspected, and when asked to investigate or audit. Do not rely on search snippets for broad changes.
- No `any` unless absolutely necessary.
- Inline single-line helpers that have only one call site.
- Check `node_modules` or the installed Python package for external API types; don't guess.
- No inline imports (`await import()`, `import("pkg").Type`). Top-level imports only. The lazy RapidOCR import in `ocr.py` is the one intentional exception: it keeps startup and tests fast.
- Never remove or downgrade code to fix type errors from outdated deps; upgrade the dep instead.
- Always ask before removing functionality or code that appears intentional.
- Do not preserve backward compatibility unless the user asks for it. Saved `.split.json` files are the exception (see Project Rules).
- Comments explain a non-obvious why, never what the next line does.

## Commands

- Setup: `make install`. Run for real: `make serve`. Develop: `make dev`.
- After code changes (not docs): `make test` (pytest, vitest, and `tsc` type check). Fix all failures before reporting. The tests are fast and offline, so run them freely.
- Run a single backend test: `cd backend && uv run pytest -q tests/test_parser.py -k <name>`.
- Run a single frontend test: `cd frontend && npx vitest run src/lib/split.test.ts`.
- If you create or modify a test file, run it and iterate until it passes.
- Fixing a misread receipt: add the "What the scanner read" text as a failing test in `backend/tests/test_parser.py` first, then change `parser.py`.
- For ad-hoc scripts, write them to a temp file, run, edit if needed, remove when done. Don't embed long multi-line scripts in shell commands.
- To check the UI, `make build`, run the server, and look at the real screens. Type checks and tests don't show layout problems.

## Docs

- User-facing behavior changed: update [docs/user-guide.md](docs/user-guide.md).
- Screens changed: run `make screenshots` to re-take `docs/images/`, then look at the new images. If the flow changed, update `scripts/capture_guide.py` first.
- Structure, API, parser rules, or split math changed: update the matching page in [docs/architecture/](docs/architecture/) and the Mermaid diagram in [docs/diagrams/](docs/diagrams/).
- Diagrams live only in `docs/diagrams/`; other docs link to them.

## Dependencies

- Treat dependency and lockfile changes (`backend/uv.lock`, `frontend/package-lock.json`) as reviewed code. Say why a new dependency is worth it before adding it.
- Python: `uv add <pkg>` / `uv add --dev <pkg>`. JavaScript: `npm install <pkg>` from `frontend/`.
- Don't run package lifecycle scripts the user hasn't seen. Prefer `npm install --ignore-scripts` when adding unfamiliar packages.

## Git

- Never commit unless the user asks.
- Only commit files you changed. Stage explicit paths (`git add <path1> <path2>`); never `git add -A` / `git add .`.
- Before committing, run `git status` and verify you are only staging your files.
- Message format: `{feat,fix,docs,chore}[(backend|frontend|docs)]: <message>`. Informative and concise.
- Never run: `git reset --hard`, `git checkout .`, `git clean -fd`, `git stash`, `git commit --no-verify`, or force push.

## Changelog

Location: [CHANGELOG.md](CHANGELOG.md).

Sections under `## [Unreleased]`: `### Breaking Changes` (saved files or setup that need action), `### Added`, `### Changed`, `### Fixed`, `### Removed`.

Rules:

- All new entries go under `## [Unreleased]`. Read the full section first and append to existing subsections; never duplicate them.
- Write entries for the user: what changed in behavior, with a concrete example when it helps, not which function moved.
- Released version sections (e.g. `## [0.1.0]`) are immutable; never modify them.

## User Override

If the user's instructions conflict with any rule in this document, ask for explicit confirmation before overriding. Only then execute their instructions.

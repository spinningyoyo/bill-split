# Contributing to Bill Split

## Philosophy

**Bill Split is small on purpose.** It splits one restaurant receipt for one person running it at home. It has no accounts, no database, no cloud services, and the photo is never kept.

A change should make that job faster or more accurate. Ledgers, multi-user sync, or hosted OCR change what the app is, so discuss them first.

## The One Rule

**You must understand your code.** If you cannot explain what your change does and how it interacts with the rest of the app, don't merge it.

Using AI to write code is fine. Merging AI-generated code you don't understand is not.

If you use an agent, run it from the repo root so it picks up [AGENTS.md](AGENTS.md) (Claude Code reads it through [CLAUDE.md](CLAUDE.md)). Your agent must follow the rules in that file.

## Setup

Needs [uv](https://docs.astral.sh/uv/) and Node 20.19+ (or 22.12+).

```sh
make install   # Python and JS dependencies
make dev       # API on :8000 with reload, Vite on :5173 with hot reload
```

`make dev` is also reachable from your phone on the same Wi-Fi at the Vite address.

## Before Committing

```sh
make test
```

It runs pytest, vitest, and the TypeScript type check. All must pass.

For UI changes, also look at the affected screens on a phone-sized window. Tests don't catch layout problems.

## Fixing a Receipt That Reads Wrong

This is the most common change.

1. Open the receipt in the app and copy **What the scanner read** from the bottom of the Review screen.
2. Add a test in `backend/tests/test_parser.py` that feeds those lines to the parser and expects the right items and totals. Watch it fail.
3. Change `backend/src/bill_split_backend/parser.py` until it passes, without breaking the other tests.
4. If the fix adds or changes a parsing rule, update the rule tables in [docs/architecture/backend.md](docs/architecture/backend.md).

## Changelog

Add an entry under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) for any change a user would notice. The format rules are in [AGENTS.md](AGENTS.md#changelog).

## Where Things Are Explained

- [User guide](docs/user-guide.md): how the app is used.
- [Architecture](docs/architecture/overview.md): what runs where and why.
- [Diagrams](docs/diagrams/): scan flow, screen flow, split math, data model.

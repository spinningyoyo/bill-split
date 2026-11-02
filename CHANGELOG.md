# Changelog

## [Unreleased]

### Added

- First version: scan a receipt photo with local OCR, fix what it misread, tap who had what, and get per-person totals with tax and tip shared in proportion. Totals always add up to the bill to the cent.
- Tip as % before tax, % after tax, a fixed amount, or the tip printed on the receipt.
- Save and reopen splits (browser list or `.split.json` file). The receipt photo is never stored.
- Runs on your laptop with `make serve` and opens on your phone over home Wi-Fi.
- Review warns when the items match the subtotal but subtotal + tax (+ tip) doesn't match the printed total, which usually means the tax was misread.
- MIT license.

### Fixed

- Amounts with a thousands comma are read: a `TOTAL 1,252.06` line used to be ignored.
- A "Total Tax" line under separate state and city tax lines no longer doubles the tax.
- Opening a `.split.json` with an absurd quantity or tip percent no longer freezes the page; values are limited to what the app itself allows (quantity 1-99, tip 0-100%).

### Changed

- Fonts are bundled with the app instead of loaded from Google Fonts, so the page makes no requests outside your network.

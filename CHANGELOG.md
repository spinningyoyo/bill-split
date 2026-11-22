# Changelog

## [Unreleased]

### Added

- First version: scan a receipt photo with local OCR, fix what it misread, tap who had what, and get per-person totals with tax and tip shared in proportion. Totals always add up to the bill to the cent.
- Tip as % before tax, % after tax, a fixed amount, or the tip printed on the receipt.
- Save and reopen splits (browser list or `.split.json` file). The receipt photo is never stored.
- Runs on your laptop with `make serve` and opens on your phone over home Wi-Fi.
- Review warns when the items match the subtotal but subtotal + tax (+ tip) doesn't match the printed total, which usually means the tax was misread.
- MIT license.
- Receipts paid by different people. On Tax & tip, pick who paid each receipt. The Summary now opens with **Who pays whom**, the fewest payments that settle everyone. Example: you paid dinner ($104.07) and Alex paid the bar ($29.57), so Alex pays you $16.48, Sam pays you $15.46 and Jordan pays you $32.83. Copy as text includes the payments.
- Several receipts in one split. On Review, **Another receipt from this outing?** adds one by photo, upload or by hand. You add the people once, each receipt keeps its own tax and tip, and the Summary shows one total per person with a breakdown per receipt. Example: dinner $104.07 plus drinks $29.57 gives one $133.64 split, where someone who had nothing at the bar pays none of the bar's tax or tip.

### Fixed

- Amounts with a thousands comma are read: a `TOTAL 1,252.06` line used to be ignored.
- A "Total Tax" line under separate state and city tax lines no longer doubles the tax.
- Opening a `.split.json` with an absurd quantity or tip percent no longer freezes the page; values are limited to what the app itself allows (quantity 1-99, tip 0-100%).

### Changed

- New look: a pixel-art bird whose beak is the split bill, on a warm butter background. Buttons stay the same green.
- **Rescan** on Review now reads a new photo of that receipt in place instead of going back to the Start screen.
- Saved splits use a new file format (version 2). Older `.split.json` files and splits saved in the browser still open, as a split with one receipt.
- Fonts are bundled with the app instead of loaded from Google Fonts, so the page makes no requests outside your network.

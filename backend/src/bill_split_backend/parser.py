"""Turn OCR word boxes into a structured US restaurant receipt.

Pure functions only: no OCR or image code here, so the parsing rules can be
tested with hand-made word lists.
"""

from __future__ import annotations

import math
import re
import statistics
from dataclasses import dataclass

LOW_CONFIDENCE = 0.85


@dataclass(frozen=True)
class Word:
    text: str
    confidence: float
    # Four corner points, clockwise from top-left, in image pixels.
    box: tuple[tuple[float, float], ...]


@dataclass(frozen=True)
class Line:
    text: str
    confidence: float


@dataclass
class ParsedItem:
    name: str
    qty: int
    price: float | None
    unit_price: float | None
    confidence: float
    flag: str | None  # None | "low_confidence" | "no_price"
    raw: str


@dataclass
class ParsedReceipt:
    merchant: str | None
    items: list[ParsedItem]
    subtotal: float | None
    tax: float | None
    tip: float | None
    total: float | None
    lines: list[str]


# --------------------------------------------------------------------------
# Words -> lines
# --------------------------------------------------------------------------


def _dist(a: tuple[float, float], b: tuple[float, float]) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _box_height(box: tuple[tuple[float, float], ...]) -> float:
    return (_dist(box[0], box[3]) + _dist(box[1], box[2])) / 2


def _box_width(box: tuple[tuple[float, float], ...]) -> float:
    return (_dist(box[0], box[1]) + _dist(box[3], box[2])) / 2


def _skew_angle(words: list[Word]) -> float:
    """Median slope of wide text boxes, in radians. 0 when unknown."""
    angles = [
        math.atan2(w.box[1][1] - w.box[0][1], w.box[1][0] - w.box[0][0])
        for w in words
        if _box_width(w.box) > 2 * _box_height(w.box)
    ]
    return statistics.median(angles) if angles else 0.0


def group_lines(words: list[Word]) -> list[Line]:
    """Group word boxes into text lines, top to bottom, tolerating skew."""
    if not words:
        return []
    angle = _skew_angle(words)
    cos_a, sin_a = math.cos(-angle), math.sin(-angle)

    placed = []
    for w in words:
        cx = sum(p[0] for p in w.box) / len(w.box)
        cy = sum(p[1] for p in w.box) / len(w.box)
        # Rotate the centre so skewed lines become horizontal.
        rx = cx * cos_a - cy * sin_a
        ry = cx * sin_a + cy * cos_a
        placed.append((ry, rx, _box_height(w.box), w))
    placed.sort(key=lambda t: t[0])

    tolerance = 0.5 * (statistics.median(p[2] for p in placed) or 1.0)
    groups: list[list[tuple[float, float, Word]]] = []
    for ry, rx, _h, w in placed:
        if groups:
            current = groups[-1]
            line_y = sum(g[0] for g in current) / len(current)
            if abs(ry - line_y) <= tolerance:
                current.append((ry, rx, w))
                continue
        groups.append([(ry, rx, w)])

    lines = []
    for group in groups:
        group.sort(key=lambda g: g[1])
        text = " ".join(g[2].text.strip() for g in group if g[2].text.strip())
        if text:
            lines.append(Line(text=text, confidence=min(g[2].confidence for g in group)))
    return lines


# --------------------------------------------------------------------------
# Prices
# --------------------------------------------------------------------------

# "1,234.56" uses a comma for thousands; "6,00" is OCR reading the decimal point as a comma.
_MONEY = re.compile(r"\(?(?P<neg1>-)?\$?(?P<int>\d{1,3}(?:,\d{3})+|\d{1,5})[.,](?P<dec>\d{2})\)?(?P<neg2>-)?")
# Characters OCR commonly confuses with digits, applied only to price tokens.
_DIGIT_FIX = str.maketrans(
    {"O": "0", "o": "0", "D": "0", "Q": "0", "l": "1", "I": "1", "|": "1", "S": "5", "s": "5", "B": "8", "Z": "2"}
)
_FLAG_TOKEN = re.compile(r"[A-Z]{1,2}")  # e.g. a trailing "T" (taxable) or "F" (food)


def _money(token: str) -> float | None:
    if not any(ch.isdigit() for ch in token):
        return None
    m = _MONEY.fullmatch(token.translate(_DIGIT_FIX))
    if not m:
        return None
    value = int(m["int"].replace(",", "")) + int(m["dec"]) / 100
    if m["neg1"] or m["neg2"] or token.startswith("("):
        value = -value
    return round(value, 2)


def split_price(text: str) -> tuple[str, float | None]:
    """Split "Chicken Burrito 13.25 T" into ("Chicken Burrito", 13.25)."""
    tokens = text.split()
    if not tokens:
        return "", None
    if len(tokens) >= 2 and _FLAG_TOKEN.fullmatch(tokens[-1]) and _money(tokens[-2]) is not None:
        tokens = tokens[:-1]

    price = _money(tokens[-1])
    consumed = 1
    if price is None and len(tokens) >= 2:
        # OCR sometimes splits a price: "$ 15.00", "15 .00", "15. 00".
        price = _money(tokens[-2] + tokens[-1])
        consumed = 2
    if price is None:
        return text.strip(), None

    rest = " ".join(tokens[:-consumed]).rstrip(" $:").strip()
    return rest, price


# --------------------------------------------------------------------------
# Line classification
# --------------------------------------------------------------------------

_SKIP_WORDS = {
    "VISA", "MASTERCARD", "MC", "AMEX", "DISCOVER", "CASH", "CHANGE", "TENDER", "TENDERED",
    "AUTH", "APPROVED", "APPROVAL", "CARD", "PAYMENT", "PAID", "ACCT", "REF", "TERMINAL",
    "CHIP", "CONTACTLESS", "DEBIT", "CREDIT",
}
_SUBTOTAL_PREFIXES = ("SUBTOTAL", "SUBTTL", "SUBTOT", "NETTOTAL", "ITEMTOTAL")
_TOTAL_PREFIXES = ("TOTAL", "GRANDTOTAL", "AMOUNTDUE", "AMTDUE", "BALANCEDUE", "BALDUE", "TOTALDUE")
_TIP_PREFIXES = ("TIP", "GRATUITY", "GRAT", "AUTOGRAT", "SERVICECHARGE", "SERVICECHG", "SVCCHG", "SVCCHARGE")
_DISCOUNT_WORDS = {"DISCOUNT", "COUPON", "PROMO", "COMP", "OFF"}
_MODIFIER_PREFIXES = ("-", "+", "*", ">", "ADD ", "NO ", "EXTRA ", "SUB ", "W/", "WITH ")
_UNIT_WORDS = {"OZ", "PC", "PCS", "LB", "LBS", "IN", "PIECE", "PIECES", "CT", "G", "ML", "L", "INCH"}


def _words(text: str) -> list[str]:
    return re.sub(r"[^A-Z ]", " ", text.upper()).split()


def classify(rest: str) -> str:
    """Return one of: subtotal, tax, tip, total, skip, discount, item."""
    words = _words(rest)
    compact = "".join(words)
    upper = rest.upper()
    if not compact:
        return "item"
    if compact.startswith(_SUBTOTAL_PREFIXES):
        return "subtotal"
    if "SUGGEST" in compact or "GUIDE" in compact or re.match(r"^\s*\d{1,2}\s*%", upper):
        return "skip"  # printed tip suggestions
    if compact.startswith(_TIP_PREFIXES):
        return "tip"
    if "TAX" in words and len(words) <= 5:
        return "tax"
    if compact.startswith(_TOTAL_PREFIXES):
        return "total"
    if _SKIP_WORDS.intersection(words):
        return "skip"
    if _DISCOUNT_WORDS.intersection(words):
        return "discount"
    return "item"


# --------------------------------------------------------------------------
# Items
# --------------------------------------------------------------------------

_UNIT_PRICE = re.compile(r"(?P<q>\d{1,2})\s*@\s*\$?(?P<u>\d{1,5}[.,]\d{2})(?:\s*(?:EA|ea|each))?")
_LEADING_QTY = re.compile(r"^(?P<q>\d{1,2})\s*[xX@]?\s+(?P<name>.+)$")
_TRAILING_QTY = re.compile(r"^(?P<name>.+?)\s+[xX]\s?(?P<q>\d{1,2})$")
_LEADING_CODE = re.compile(r"^\d{3,}\s+")


def _nice_name(name: str) -> str:
    name = re.sub(r"\.{2,}|_{2,}", " ", name)
    name = _LEADING_CODE.sub("", name)
    name = re.sub(r"\s+", " ", name).strip(" .:-+*#>")
    # Drop trailing number fragments left by a garbled price, e.g. "Margarita 3..0".
    words = name.split(" ")
    while len(words) > 1 and not any(c.isalpha() for c in words[-1]):
        words.pop()
    name = " ".join(words)
    letters = [c for c in name if c.isalpha()]
    if letters and all(c.isupper() for c in letters):
        name = " ".join(w[:1].upper() + w[1:].lower() for w in name.split(" "))
    return name


def parse_quantity(rest: str) -> tuple[str, int, float | None]:
    """Pull a quantity (and unit price, if printed) out of an item name."""
    m = _UNIT_PRICE.search(rest)
    if m:
        name = (rest[: m.start()] + " " + rest[m.end() :]).strip()
        return _nice_name(name), int(m["q"]), float(m["u"].replace(",", "."))

    m = _LEADING_QTY.match(rest)
    if m:
        qty = int(m["q"])
        next_word = m["name"].split()[0].upper().strip(".")
        if 1 <= qty <= 50 and next_word not in _UNIT_WORDS:
            return _nice_name(m["name"]), qty, None

    m = _TRAILING_QTY.match(rest)
    if m and 1 <= int(m["q"]) <= 50:
        return _nice_name(m["name"]), int(m["q"]), None

    return _nice_name(rest), 1, None


def _has_letters(text: str, at_least: int = 1) -> bool:
    return sum(c.isalpha() for c in text) >= at_least


def _make_item(rest: str, price: float | None, confidence: float, raw: str) -> ParsedItem:
    name, qty, unit_price = parse_quantity(rest)
    flag = None
    if price is None and unit_price is not None:
        # "3 @ 11.00" survived but the line total didn't: work it out, and ask for a check.
        price = round(qty * unit_price, 2)
        flag = "low_confidence"
    elif price is None:
        flag = "no_price"
    elif confidence < LOW_CONFIDENCE:
        flag = "low_confidence"
    return ParsedItem(
        name=name, qty=qty, price=price, unit_price=unit_price,
        confidence=round(confidence, 3), flag=flag, raw=raw,
    )


def parse_lines(lines: list[Line]) -> ParsedReceipt:
    items: list[ParsedItem] = []
    subtotal = total = tip = None
    taxes: list[float] = []
    tax_total: float | None = None  # a "Total Tax" line already sums the tax lines above it
    merchant = None
    in_summary = False
    pending_name: Line | None = None  # an item name whose price may be on the next line

    def flush_pending() -> None:
        """Keep an unpriced name as a flagged item rather than silently dropping it."""
        nonlocal pending_name
        if pending_name is not None:
            items.append(_make_item(pending_name.text, None, pending_name.confidence, pending_name.text))
            pending_name = None

    for line in lines:
        rest, price = split_price(line.text)
        kind = classify(rest)

        if kind in ("subtotal", "tax", "tip", "total"):
            if not in_summary:
                flush_pending()
            in_summary = True
            if price is None:
                continue
            if kind == "subtotal" and subtotal is None:
                subtotal = price
            elif kind == "tax" and total is None:
                if "TOTAL" in _words(rest):
                    tax_total = price
                else:
                    taxes.append(price)
            elif kind == "tip" and tip is None:
                tip = abs(price)
            elif kind == "total" and total is None:
                total = price
            continue

        if in_summary or kind == "skip":
            continue

        if price is None:
            if not items:
                if merchant is None and _has_letters(rest, 3):
                    merchant = _nice_name(rest)
                continue
            if _has_letters(rest, 2) and not rest.upper().startswith(_MODIFIER_PREFIXES):
                flush_pending()
                pending_name = line
            continue

        if not _has_letters(rest):
            # A bare price: it belongs to the name on the line above.
            if pending_name is not None:
                conf = min(pending_name.confidence, line.confidence)
                items.append(_make_item(pending_name.text, price, conf, f"{pending_name.text} {line.text}"))
                pending_name = None
            continue

        flush_pending()
        if price == 0:
            continue  # free modifiers like "No onion 0.00"
        if kind == "discount":
            price = -abs(price)
        items.append(_make_item(rest, price, line.confidence, line.text))

    flush_pending()

    tax = tax_total if tax_total is not None else (round(sum(taxes), 2) if taxes else None)
    priced_sum = round(sum(i.price for i in items if i.price is not None), 2)

    if subtotal is None and total is not None:
        expected = round(priced_sum + (tax or 0), 2)
        if expected == total or (tip is not None and round(expected + tip, 2) == total):
            subtotal = priced_sum

    # When the priced items already match the subtotal, priceless lines are noise
    # (section headers, modifiers) rather than missed items.
    if subtotal is not None and priced_sum == subtotal:
        items = [i for i in items if i.price is not None]

    return ParsedReceipt(
        merchant=merchant, items=items, subtotal=subtotal, tax=tax, tip=tip, total=total,
        lines=[line.text for line in lines],
    )


def parse_words(words: list[Word]) -> ParsedReceipt:
    return parse_lines(group_lines(words))

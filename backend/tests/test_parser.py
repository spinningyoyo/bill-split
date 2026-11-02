import math

import pytest

from bill_split_backend.parser import Line, Word, classify, group_lines, parse_lines, parse_words, split_price


def words_from(rows: list[str], skew_deg: float = 0.0, conf: float = 0.99) -> list[Word]:
    """Build OCR word boxes from rows like "2 Carnitas Tacos | 15.00" ("|" separates boxes)."""
    a = math.radians(skew_deg)
    rot = lambda x, y: (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a))  # noqa: E731
    words = []
    for i, row in enumerate(rows):
        x, y = 20.0, 40.0 + 50 * i
        for seg in row.split("|"):
            seg = seg.strip()
            w = 15.0 * len(seg)
            corners = ((x, y), (x + w, y), (x + w, y + 30), (x, y + 30))
            words.append(Word(text=seg, confidence=conf, box=tuple(rot(*p) for p in corners)))
            x += w + 40
    # OCR output order isn't guaranteed; make sure grouping doesn't depend on it.
    return list(reversed(words))


def lines(*texts: str, conf: float = 0.99) -> list[Line]:
    return [Line(text=t, confidence=conf) for t in texts]


TAQUERIA = [
    "LUNA TAQUERIA",
    "123 Main St | (555) 123-4567",
    "10/30/2026 | 7:45 PM",
    "2 Carnitas Tacos | 15.00",
    "Chicken Burrito | 13.25",
    "Guacamole & Chips | 9.00",
    "Horchata | 4.50",
    "3 @ 11.00 Margarita | 33.00",
    "Elote | 6.00",
    "Subtotal | 80.75",
    "Tax 8.875% | 7.17",
    "TOTAL | 87.92",
    "VISA ****1234 | 87.92",
    "Suggested tip: 18% | 14.54",
    "Thank you!",
]


def test_full_receipt():
    r = parse_words(words_from(TAQUERIA))
    assert r.merchant == "Luna Taqueria"
    assert [(i.name, i.qty, i.price) for i in r.items] == [
        ("Carnitas Tacos", 2, 15.00),
        ("Chicken Burrito", 1, 13.25),
        ("Guacamole & Chips", 1, 9.00),
        ("Horchata", 1, 4.50),
        ("Margarita", 3, 33.00),
        ("Elote", 1, 6.00),
    ]
    assert r.items[4].unit_price == 11.00
    assert (r.subtotal, r.tax, r.tip, r.total) == (80.75, 7.17, None, 87.92)
    assert all(i.flag is None for i in r.items)


def test_skewed_photo_still_groups_lines():
    r = parse_words(words_from(TAQUERIA, skew_deg=4))
    assert [i.price for i in r.items] == [15.00, 13.25, 9.00, 4.50, 33.00, 6.00]
    assert r.subtotal == 80.75


def test_group_lines_orders_words_left_to_right():
    got = group_lines(words_from(["Chicken | Burrito | 13.25"]))
    assert [line.text for line in got] == ["Chicken Burrito 13.25"]


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Chicken Burrito 13.25", ("Chicken Burrito", 13.25)),
        ("Chicken Burrito 13.25 T", ("Chicken Burrito", 13.25)),
        ("Chicken Burrito $13.25", ("Chicken Burrito", 13.25)),
        ("Chicken Burrito $ 13.25", ("Chicken Burrito", 13.25)),
        ("Elote 6.0O", ("Elote", 6.00)),  # OCR read a zero as the letter O
        ("Elote 6,00", ("Elote", 6.00)),
        ("TOTAL 1,252.06", ("TOTAL", 1252.06)),
        ("Wine Pairing $1,050.00", ("Wine Pairing", 1050.00)),
        ("Happy hour -2.00", ("Happy hour", -2.00)),
        ("Happy hour (2.00)", ("Happy hour", -2.00)),
        ("Happy hour 2.00-", ("Happy hour", -2.00)),
        ("Table 12", ("Table 12", None)),
        ("(555) 123-4567", ("(555) 123-4567", None)),
        ("E1ote", ("E1ote", None)),
    ],
)
def test_split_price(text, expected):
    assert split_price(text) == expected


@pytest.mark.parametrize(
    "rest, kind",
    [
        ("SUBTOTAL", "subtotal"),
        ("Sub-Total", "subtotal"),
        ("Sales Tax", "tax"),
        ("TAX 8.875%", "tax"),
        ("Tip", "tip"),
        ("Gratuity 18%", "tip"),
        ("Service Charge", "tip"),
        ("Total", "total"),
        ("Amount Due", "total"),
        ("Suggested Gratuity 20%", "skip"),
        ("18% Tip", "skip"),
        ("VISA ****1234", "skip"),
        ("Change", "skip"),
        ("Tri Tip Sandwich", "item"),
        ("Coupon", "discount"),
        ("Chicken Burrito", "item"),
    ],
)
def test_classify(rest, kind):
    assert classify(rest) == kind


@pytest.mark.parametrize(
    "line, name, qty, unit",
    [
        ("2x Beer 12.00", "Beer", 2, None),
        ("2 X Beer 12.00", "Beer", 2, None),
        ("Fries x2 8.00", "Fries", 2, None),
        ("Margarita 3 @ 11.00 33.00", "Margarita", 3, 11.00),
        ("16 oz Coffee 4.00", "16 oz Coffee", 1, None),
        ("1234 CHKN BURRITO 13.25", "Chkn Burrito", 1, None),
        ("KID'S MEAL 7.00", "Kid's Meal", 1, None),
    ],
)
def test_quantities_and_names(line, name, qty, unit):
    r = parse_lines(lines(line))
    assert (r.items[0].name, r.items[0].qty, r.items[0].unit_price) == (name, qty, unit)


def test_unreadable_price_is_kept_and_flagged_when_money_is_missing():
    r = parse_lines(lines("Tacos 15.00", "E1ote", "Horchata 4.50", "Subtotal 25.50"))
    assert [(i.name, i.price, i.flag) for i in r.items] == [
        ("Tacos", 15.00, None),
        ("E1ote", None, "no_price"),
        ("Horchata", 4.50, None),
    ]


def test_garbled_total_recovered_from_unit_price():
    # Real OCR output from a test photo: "33.00" came back as "3..0".
    r = parse_lines(lines("Horchata 4.50", "3 @ 11.00 Margarita 3..0", "Subtotal 37.50"))
    item = r.items[1]
    assert (item.name, item.qty, item.price, item.flag) == ("Margarita", 3, 33.00, "low_confidence")


def test_priceless_lines_dropped_when_items_already_match_subtotal():
    r = parse_lines(lines("FOOD", "Tacos 15.00", "DRINKS", "Horchata 4.50", "Subtotal 19.50"))
    assert [i.name for i in r.items] == ["Tacos", "Horchata"]


def test_price_on_next_line_is_merged():
    r = parse_lines(lines("Tacos 15.00", "Grilled Fish Platter With Rice", "22.00", "Subtotal 37.00"))
    assert [(i.name, i.price) for i in r.items] == [("Tacos", 15.00), ("Grilled Fish Platter With Rice", 22.00)]


def test_free_modifiers_ignored_paid_ones_kept():
    r = parse_lines(lines("Burger 14.00", "- No onion", "No pickles 0.00", "+ Add bacon 2.50", "Subtotal 16.50"))
    assert [(i.name, i.price) for i in r.items] == [("Burger", 14.00), ("Add bacon", 2.50)]


def test_discounts_are_negative():
    r = parse_lines(lines("Burger 14.00", "Happy Hour Discount 3.00", "Subtotal 11.00"))
    assert r.items[1].price == -3.00


def test_multiple_tax_lines_are_summed():
    r = parse_lines(lines("Burger 10.00", "Subtotal 10.00", "State Tax 0.60", "City Tax 0.25", "Total 10.85"))
    assert r.tax == 0.85


def test_total_tax_line_is_not_added_to_the_lines_above_it():
    r = parse_lines(lines("Burger 10.00", "Subtotal 10.00", "State Tax 0.50", "City Tax 0.30", "Total Tax 0.80", "Total 10.80"))
    assert r.tax == 0.80


def test_amounts_over_a_thousand_with_a_comma():
    r = parse_lines(lines("Tasting Menu 950.00", "Wine Pairing 200.00", "Subtotal 1,150.00", "Tax 102.06", "Total 1,252.06"))
    assert (r.subtotal, r.tax, r.total) == (1150.00, 102.06, 1252.06)


def test_tip_on_receipt_and_second_total():
    r = parse_lines(lines("Burger 10.00", "Subtotal 10.00", "Tax 0.89", "Total 10.89", "Tip 2.00", "Total 12.89"))
    assert (r.tip, r.total) == (2.00, 10.89)


def test_subtotal_inferred_when_missing_but_total_checks_out():
    r = parse_lines(lines("Burger 10.00", "Fries 4.00", "Tax 1.24", "Total 15.24"))
    assert r.subtotal == 14.00


def test_low_confidence_flagged():
    r = parse_lines([Line("Burger 10.00", 0.99), Line("Frles 4.00", 0.6)])
    assert [i.flag for i in r.items] == [None, "low_confidence"]


def test_empty():
    r = parse_words([])
    assert r.items == [] and r.subtotal is None and r.lines == []

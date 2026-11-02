"""End-to-end: a generated receipt photo goes through the real OCR engine."""

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from bill_split_backend.main import app

RECEIPT = [
    ("LUNA TAQUERIA", ""),
    ("2 Carnitas Tacos", "15.00"),
    ("Chicken Burrito", "13.25"),
    ("Guacamole & Chips", "9.00"),
    ("Horchata", "4.50"),
    ("3 Margarita", "33.00"),
    ("Elote", "6.00"),
    ("SUBTOTAL", "80.75"),
    ("TAX", "7.17"),
    ("TOTAL", "87.92"),
]


def photo(rotate_deg: float = 2.5) -> bytes:
    """A receipt-like JPEG: off-white paper on a dark table, slightly rotated, noisy."""
    paper = np.full((80 + 56 * len(RECEIPT), 640, 3), (238, 242, 245), np.uint8)
    for i, (left, right) in enumerate(RECEIPT):
        y = 70 + 56 * i
        cv2.putText(paper, left, (30, y), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (40, 40, 40), 2, cv2.LINE_AA)
        if right:
            (tw, _), _ = cv2.getTextSize(right, cv2.FONT_HERSHEY_SIMPLEX, 1.0, 2)
            cv2.putText(paper, right, (610 - tw, y), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (40, 40, 40), 2, cv2.LINE_AA)
    h, w = paper.shape[:2]
    canvas = np.full((h + 200, w + 200, 3), (45, 40, 35), np.uint8)
    canvas[100 : 100 + h, 100 : 100 + w] = paper
    m = cv2.getRotationMatrix2D((canvas.shape[1] / 2, canvas.shape[0] / 2), rotate_deg, 1.0)
    canvas = cv2.warpAffine(canvas, m, (canvas.shape[1], canvas.shape[0]), borderValue=(45, 40, 35))
    rng = np.random.default_rng(0)
    canvas = np.clip(canvas + rng.normal(0, 6, canvas.shape), 0, 255).astype(np.uint8)
    canvas = cv2.GaussianBlur(canvas, (3, 3), 0)
    ok, buf = cv2.imencode(".jpg", canvas, [cv2.IMWRITE_JPEG_QUALITY, 85])
    assert ok
    return buf.tobytes()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_parse_photo(client):
    res = client.post("/api/parse", files={"image": ("receipt.jpg", photo(), "image/jpeg")})
    assert res.status_code == 200, res.text
    body = res.json()
    assert [i["price"] for i in body["items"]] == [15.00, 13.25, 9.00, 4.50, 33.00, 6.00]
    assert [i["qty"] for i in body["items"]] == [2, 1, 1, 1, 3, 1]
    assert (body["subtotal"], body["tax"], body["total"]) == (80.75, 7.17, 87.92)


def test_rejects_non_image(client):
    res = client.post("/api/parse", files={"image": ("notes.txt", b"hello", "text/plain")})
    assert res.status_code == 400
    assert "image" in res.json()["detail"]


def test_health(client):
    assert client.get("/api/health").json() == {"ok": True}

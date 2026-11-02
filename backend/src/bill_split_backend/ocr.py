"""Image clean-up and OCR. The engine sits behind `read_words` so it can be swapped."""

from __future__ import annotations

import logging
import threading

import cv2
import numpy as np

from .parser import Word

MAX_SIDE = 2600

_engine = None
_lock = threading.Lock()


class ImageError(ValueError):
    pass


def _get_engine():
    global _engine
    if _engine is None:
        from rapidocr import RapidOCR

        _engine = RapidOCR()
        logging.getLogger("RapidOCR").setLevel(logging.WARNING)
    return _engine


def decode(data: bytes) -> np.ndarray:
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ImageError("That file isn't an image I can read. Try a JPEG or PNG photo.")
    return img


def preprocess(img: np.ndarray) -> np.ndarray:
    """Shrink huge photos.

    Deliberately no contrast boosting: tried CLAHE, and on JPEG photos it amplified
    compression artifacts enough to turn "33.00" into "3..0". The OCR model copes
    with uneven lighting better on its own.
    """
    h, w = img.shape[:2]
    scale = MAX_SIDE / max(h, w)
    if scale < 1:
        img = cv2.resize(img, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_AREA)
    return img


def read_words(img: np.ndarray) -> list[Word]:
    with _lock:  # one OCR run at a time; it's a single-user app
        result = _get_engine()(img)
    if result.boxes is None or result.txts is None:
        return []
    return [
        Word(text=str(text), confidence=float(score), box=tuple((float(x), float(y)) for x, y in box))
        for box, text, score in zip(result.boxes, result.txts, result.scores)
    ]


def warm_up() -> None:
    """Load the models up front so the first scan isn't slow."""
    img = np.full((80, 360, 3), 255, np.uint8)
    cv2.putText(img, "TOTAL 1.00", (10, 55), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (0, 0, 0), 2)
    read_words(img)

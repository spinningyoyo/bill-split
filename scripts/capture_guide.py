"""Regenerate the user guide's screenshots and walkthrough GIF (docs/images/).

Generates a fake receipt photo, starts the app on a spare port, drives it at phone
size in your installed Chrome, then stops the server. Run with `make screenshots`
(it builds the frontend first). Needs Google Chrome installed.
"""

from __future__ import annotations

import io
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from playwright.sync_api import Locator, Page, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "images"
PORT = 8777

# Same receipt as the worked example in the docs, so the totals match ($104.07 with a 20% tip).
RECEIPT = [
    ("LUNA TAQUERIA", "", "c", 1.2), ("412 Mission St", "", "c", 0.8), ("Table 7  Server: Ana", "", "c", 0.8),
    ("-", "", "rule", 0),
    ("2 Carnitas Tacos", "15.00", "l", 1.0), ("Chicken Burrito", "13.25", "l", 1.0),
    ("Guacamole & Chips", "9.00", "l", 1.0), ("Horchata", "4.50", "l", 1.0),
    ("3 @ 11.00 Margarita", "33.00", "l", 1.0), ("Elote", "6.00", "l", 1.0),
    ("-", "", "rule", 0),
    ("SUBTOTAL", "80.75", "l", 1.0), ("TAX", "7.17", "l", 1.0), ("TOTAL", "87.92", "l", 1.1),
    ("-", "", "rule", 0),
    ("THANK YOU!", "", "c", 0.9),
]

# A second receipt from the same night, to show splitting several receipts.
BAR = [
    ("THE TAP ROOM", "", "c", 1.2), ("88 Valencia St", "", "c", 0.8),
    ("-", "", "rule", 0),
    ("2 Hazy IPA", "14.00", "l", 1.0), ("Truffle Fries", "8.99", "l", 1.0),
    ("-", "", "rule", 0),
    ("SUBTOTAL", "22.99", "l", 1.0), ("TAX", "1.98", "l", 1.0), ("TOTAL", "24.97", "l", 1.1),
]

# A translucent green dot where the next tap lands, so the GIF shows what was pressed.
TAP_JS = """([x, y]) => {
  const d = document.createElement('div');
  d.id = '__tap';
  Object.assign(d.style, {position:'fixed', left:(x-22)+'px', top:(y-22)+'px', width:'44px', height:'44px',
    borderRadius:'50%', background:'rgba(31,107,58,0.28)', border:'3px solid rgba(31,107,58,0.85)',
    zIndex: 99999, pointerEvents:'none'});
  document.body.appendChild(d);
}"""


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        receipt, bar = Path(tmp) / "luna-taqueria.jpg", Path(tmp) / "tap-room.jpg"
        make_receipt(receipt, RECEIPT)
        make_receipt(bar, BAR)
        server = start_server()
        try:
            frames = capture(f"http://127.0.0.1:{PORT}/", receipt, bar)
        finally:
            server.terminate()
            server.wait(timeout=10)
    first, *rest = frames
    first[0].save(OUT / "walkthrough.gif", save_all=True, append_images=[f for f, _ in rest],
                  duration=[ms for _, ms in frames], loop=0, optimize=True)
    print(f"Wrote {len(frames)}-frame GIF and screenshots to {OUT.relative_to(ROOT)}/")


def make_receipt(path: Path, lines: list[tuple[str, str, str, float]]) -> None:
    """A receipt-like photo: off-white paper on a dark table, slightly rotated, noisy."""
    font, width = cv2.FONT_HERSHEY_SIMPLEX, 680
    paper = np.full((100 + 60 * len(lines), width, 3), (236, 241, 244), np.uint8)
    for i, (left, right, kind, scale) in enumerate(lines):
        y = 80 + 60 * i
        if kind == "rule":
            for x in range(30, width - 30, 18):
                cv2.line(paper, (x, y - 12), (x + 9, y - 12), (90, 90, 90), 2)
            continue
        (tw, _), _ = cv2.getTextSize(left, font, scale, 2)
        x = (width - tw) // 2 if kind == "c" else 34
        cv2.putText(paper, left, (x, y), font, scale, (35, 35, 35), 2, cv2.LINE_AA)
        if right:
            (tw, _), _ = cv2.getTextSize(right, font, scale, 2)
            cv2.putText(paper, right, (width - 34 - tw, y), font, scale, (35, 35, 35), 2, cv2.LINE_AA)
    h, w = paper.shape[:2]
    table = np.full((h + 260, w + 260, 3), (58, 72, 92), np.uint8)
    table[130 : 130 + h, 130 : 130 + w] = paper
    m = cv2.getRotationMatrix2D((table.shape[1] / 2, table.shape[0] / 2), 2.0, 1.0)
    table = cv2.warpAffine(table, m, (table.shape[1], table.shape[0]), borderValue=(58, 72, 92))
    light = np.linspace(1.05, 0.85, table.shape[0])[:, None, None]
    noise = np.random.default_rng(1).normal(0, 5, table.shape)
    table = cv2.GaussianBlur(np.clip(table * light + noise, 0, 255).astype(np.uint8), (3, 3), 0)
    cv2.imwrite(str(path), table, [cv2.IMWRITE_JPEG_QUALITY, 88])


def start_server() -> subprocess.Popen:
    server = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "bill_split_backend.main:app", "--host", "127.0.0.1", "--port", str(PORT)],
        cwd=ROOT / "backend", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    deadline = time.time() + 60  # loading the OCR models takes a few seconds
    while time.time() < deadline:
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/health", timeout=1)
            return server
        except OSError:
            if server.poll() is not None:
                break
            time.sleep(0.5)
    server.terminate()
    sys.exit(f"The server didn't start on port {PORT}. Is something else using it?")


def capture(base: str, receipt: Path, bar: Path) -> list[tuple[Image.Image, int]]:
    """Walk through one split, saving a screenshot per step. Returns GIF frames with durations in ms."""
    frames: list[tuple[Image.Image, int]] = []

    def frame(page: Page, ms: int = 900) -> None:
        img = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
        frames.append((img.resize((img.width // 2, img.height // 2), Image.LANCZOS), ms))

    def shot(page: Page, name: str) -> None:
        page.wait_for_timeout(250)
        page.screenshot(path=OUT / f"{name}.png")

    def tap(page: Page, target: Locator, ms: int = 500) -> None:
        target.scroll_into_view_if_needed()
        box = target.bounding_box()
        assert box, "tap target is not visible"
        page.evaluate(TAP_JS, [box["x"] + box["width"] / 2, box["y"] + box["height"] / 2])
        frame(page, ms)
        page.evaluate("document.getElementById('__tap')?.remove()")
        target.click()
        page.wait_for_timeout(150)

    def upload(page: Page, button: Locator, photo: Path) -> None:
        # Upload rather than camera: a camera can't be recorded.
        with page.expect_file_chooser() as chooser:
            tap(page, button, 700)
        chooser.value.set_files(photo)
        page.wait_for_selector("text=Reading the receipt", timeout=5000)
        frame(page, 1000)

    def card(page: Page, name: str) -> Locator:
        return page.locator("section").filter(has=page.get_by_text(name, exact=True)).first

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.goto(base)
        page.wait_for_selector("text=Scan a receipt")
        shot(page, "01-start")
        frame(page, 1600)

        upload(page, page.get_by_role("button", name="Upload an image"), receipt)
        page.wait_for_selector("text=Review items", timeout=60000)
        page.wait_for_timeout(300)
        shot(page, "02-review")
        frame(page, 2200)

        upload(page, page.get_by_role("button", name="Upload", exact=True), bar)
        page.wait_for_selector("text=Review 2 receipts", timeout=60000)
        page.wait_for_timeout(800)  # the new receipt scrolls into view
        shot(page, "03-second-receipt")
        frame(page, 2200)

        tap(page, page.get_by_role("button", name="Continue"))
        page.wait_for_selector("text=Who's splitting?")
        frame(page, 800)
        field = page.get_by_placeholder("Add a name")
        for name in ["Alex", "Sam", "Jordan"]:
            field.fill(name)
            frame(page, 450)
            tap(page, page.get_by_role("button", name="Add", exact=True), 450)
        field.blur()
        shot(page, "04-people")
        frame(page, 1300)

        tap(page, page.get_by_role("button", name="Continue"))
        page.wait_for_selector("text=Who had what?")
        frame(page, 1000)
        tap(page, card(page, "Carnitas Tacos").get_by_role("button", name="Me", exact=True))
        tap(page, card(page, "Chicken Burrito").get_by_role("button", name="Alex", exact=True))
        tap(page, card(page, "Guacamole & Chips").get_by_role("button", name="All", exact=True))
        tap(page, card(page, "Horchata").get_by_role("button", name="Sam", exact=True))
        marg = card(page, "Margarita")
        tap(page, marg.get_by_role("button", name="Split by unit"), 700)
        units = marg.locator("div.flex-wrap")
        for i, name in enumerate(["Me", "Alex", "Jordan"]):
            tap(page, units.nth(i).get_by_role("button", name=name, exact=True), 450)
        elote = card(page, "Elote")
        tap(page, elote.get_by_role("button", name="Sam", exact=True), 450)
        tap(page, elote.get_by_role("button", name="Jordan", exact=True), 450)
        marg.scroll_into_view_if_needed()
        page.evaluate("window.scrollBy(0, 120)")
        shot(page, "05-assign")
        frame(page, 1200)
        ipa = card(page, "Hazy IPA")
        tap(page, ipa.get_by_role("button", name="Alex", exact=True), 450)
        tap(page, ipa.get_by_role("button", name="Jordan", exact=True), 450)
        tap(page, card(page, "Truffle Fries").get_by_role("button", name="All", exact=True))
        frame(page, 1200)

        tap(page, page.get_by_role("button", name="Continue"))
        page.wait_for_selector("text=Tax & tip")
        shot(page, "06-tax-tip")
        frame(page, 2000)
        tap(page, page.get_by_role("group", name="Who paid The Tap Room").get_by_role("button", name="Alex"), 700)
        frame(page, 1200)

        tap(page, page.get_by_role("button", name="See who owes what"))
        page.wait_for_selector("text=Who owes what")
        page.wait_for_timeout(300)
        shot(page, "07-summary")
        frame(page, 3000)

        # End on a shared item's breakdown.
        tap(page, page.get_by_role("button").filter(has_text="Sam").last, 600)
        frame(page, 2600)
        browser.close()
    return frames


if __name__ == "__main__":
    main()

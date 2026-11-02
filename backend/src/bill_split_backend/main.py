"""HTTP API: POST /api/parse reads a receipt photo. Also serves the built frontend."""

from __future__ import annotations

import argparse
import os
import socket
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles

from .ocr import ImageError, decode, preprocess, read_words, warm_up
from .parser import ParsedReceipt, parse_words

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
FRONTEND_DIST = Path(
    os.environ.get("BILL_SPLIT_FRONTEND", Path(__file__).resolve().parents[3] / "frontend" / "dist")
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.environ.get("BILL_SPLIT_SKIP_WARMUP") != "1":
        warm_up()
    yield


app = FastAPI(title="Bill Split", lifespan=lifespan)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.post("/api/parse", response_model=ParsedReceipt)
def parse_receipt(image: UploadFile = File(...)) -> ParsedReceipt:
    # A plain `def` endpoint: FastAPI runs it in a worker thread, so OCR doesn't block the server.
    data = image.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="That image is over 20 MB.")
    try:
        img = decode(data)
    except ImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return parse_words(read_words(preprocess(img)))


if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")


def _lan_ip() -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))  # no packet is sent; this just picks the LAN interface
            return s.getsockname()[0]
    except OSError:
        return None


def main() -> None:
    ap = argparse.ArgumentParser(description="Run the Bill Split server.")
    ap.add_argument("--host", default="0.0.0.0")
    ap.add_argument("--port", type=int, default=8000)
    args = ap.parse_args()

    if FRONTEND_DIST.is_dir():
        ip = _lan_ip()
        print(f"\n  Bill Split on this computer:  http://localhost:{args.port}")
        if ip and args.host == "0.0.0.0":
            print(f"  On your phone (same Wi-Fi):   http://{ip}:{args.port}\n")
    else:
        print(f"\n  API only: no frontend build at {FRONTEND_DIST}. Run `make build` first.\n")
    uvicorn.run(app, host=args.host, port=args.port)

#!/usr/bin/env python3
"""Fetch Kokoro-82M ONNX assets into pipeline/audio/.models/ (not shipped in app)."""
from __future__ import annotations

import sys
import urllib.request
from pathlib import Path

WORK = Path(__file__).resolve().parent
MODEL_DIR = WORK / ".models"

# hexgrad/Kokoro-82M weights repackaged for ONNX (Apache-2.0 model)
ASSETS = {
    "kokoro-v1.0.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx",
    "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin",
}


def download(url: str, dest: Path) -> None:
    if dest.is_file() and dest.stat().st_size > 0:
        print(f"OK   {dest.name} ({dest.stat().st_size // 1024} KB)")
        return
    print(f"GET  {url}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(url, timeout=600) as resp:
        data = resp.read()
    dest.write_bytes(data)
    print(f"     → {dest} ({len(data) // 1024} KB)")


def main() -> int:
    for name, url in ASSETS.items():
        try:
            download(url, MODEL_DIR / name)
        except Exception as e:
            print(f"FAIL {name}: {e}", file=sys.stderr)
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
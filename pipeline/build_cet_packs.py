#!/usr/bin/env python3
"""Compatibility wrapper: CET pack building moved to pipeline/build_packs.py."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_packs import main as build_main  # noqa: E402


if __name__ == "__main__":
    argv = [
        a
        for a in sys.argv[1:]
        if a not in ("--cet4", "--cet6", "--cet6-full", "--export-batches", "--force-batches")
    ]
    raise SystemExit(build_main(argv))

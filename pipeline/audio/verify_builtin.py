#!/usr/bin/env python3
"""Verify pack audio* fields match builtin mp3 on disk (MD5 hash6)."""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "static" / "data" / "pack_challenge_100.json"
BUILTIN = ROOT / "static" / "audio" / "builtin"
NAME_RE = re.compile(r"^c100_\d{4}_[a-f0-9]{6}\.mp3$")

ACCENT_FIELDS = (
    ("us", "audioFileUs", ("audioFile",), BUILTIN / "us"),
    ("uk", "audioFileUk", (), BUILTIN / "uk"),
)


def hash6(path: Path) -> str:
    h = hashlib.md5()
    h.update(path.read_bytes())
    return h.hexdigest()[:6]


def check_accent(
    words: list[dict],
    field: str,
    legacy_fields: tuple[str, ...],
    folder: Path,
    required: bool,
) -> tuple[list[str], float]:
    errs: list[str] = []
    total = 0.0
    legacy_root = BUILTIN
    for w in words:
        wid = w["id"]
        fn = w.get(field)
        used_legacy = False
        if not fn:
            for legacy in legacy_fields:
                if w.get(legacy):
                    fn = w[legacy]
                    used_legacy = True
                    break
        if not fn:
            if required:
                errs.append(f"{wid}: missing {field}")
            continue
        if used_legacy and required:
            errs.append(f"{wid}: missing {field} (only legacy field present)")
        if not NAME_RE.match(fn):
            errs.append(f"{wid}: bad {field} name {fn!r}")
            continue
        path = folder / fn
        if not path.is_file() and used_legacy and field == "audioFileUs":
            path = legacy_root / fn
        if not path.is_file():
            errs.append(f"{wid}: missing file {fn} under {folder.name}")
            continue
        h6 = hash6(path)
        expect = fn.rsplit("_", 1)[-1].removesuffix(".mp3")
        if h6 != expect:
            errs.append(f"{wid}: hash mismatch file={h6} name={expect}")
        total += path.stat().st_size
    return errs, total


def main() -> int:
    data = json.loads(PACK.read_text(encoding="utf-8"))
    words = data.get("words", [])
    all_errs: list[str] = []

    us_errs, us_kb = check_accent(
        words, "audioFileUs", ("audioFile",), BUILTIN / "us", required=True
    )
    all_errs.extend(us_errs)

    uk_errs, uk_kb = check_accent(
        words, "audioFileUk", (), BUILTIN / "uk", required=True
    )
    all_errs.extend(uk_errs)

    us_slow_errs, us_slow_kb = check_accent(
        words, "audioFileUsSlow", (), BUILTIN / "us" / "slow", required=True
    )
    all_errs.extend(us_slow_errs)
    uk_slow_errs, uk_slow_kb = check_accent(
        words, "audioFileUkSlow", (), BUILTIN / "uk" / "slow", required=True
    )
    all_errs.extend(uk_slow_errs)

    us_names = {w.get("audioFileUs") or w.get("audioFile") for w in words} - {None}
    uk_names = {w.get("audioFileUk") for w in words if w.get("audioFileUk")}
    us_slow_names = {w.get("audioFileUsSlow") for w in words if w.get("audioFileUsSlow")}
    uk_slow_names = {w.get("audioFileUkSlow") for w in words if w.get("audioFileUkSlow")}

    for label, folder, names in (
        ("us", BUILTIN / "us", us_names),
        ("uk", BUILTIN / "uk", uk_names),
        ("us/slow", BUILTIN / "us" / "slow", us_slow_names),
        ("uk/slow", BUILTIN / "uk" / "slow", uk_slow_names),
    ):
        if not folder.is_dir():
            continue
        extra = [p.name for p in folder.glob("c100_*.mp3") if p.name not in names]
        if extra:
            all_errs.append(f"orphan [{label}] mp3: {extra[:5]}{'…' if len(extra) > 5 else ''}")

    print(
        f"US builtin: {us_kb / 1024:.1f} KB; UK builtin: {uk_kb / 1024:.1f} KB; "
        f"US slow: {us_slow_kb / 1024:.1f} KB; UK slow: {uk_slow_kb / 1024:.1f} KB"
    )
    if all_errs:
        for e in all_errs:
            print(f"FAIL {e}", file=sys.stderr)
        return 1
    print("OK builtin audio aligns with pack")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
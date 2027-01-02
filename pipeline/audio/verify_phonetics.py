#!/usr/bin/env python3
"""Verify phonetics classroom manifest ↔ builtin US/UK mp3 consistency."""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "src" / "data" / "phoneticsAudio.ts"
BUILTIN = ROOT / "static" / "audio" / "builtin"
PHONICS = ROOT / "src" / "data" / "phonicsData.ts"
EXAMPLES = ROOT / "src" / "data" / "phonemeQuizExamples.ts"
MINIMAL_PAIRS = ROOT / "src" / "data" / "phonemeMinimalPairs.ts"
UI = ROOT / "src" / "utils" / "phoneticsUi.ts"
NAME_RE = re.compile(r"^ph_[pw]_[a-z0-9_]+_[a-f0-9]{6}\.mp3$")


def hash6(path: Path) -> str:
    return hashlib.md5(path.read_bytes()).hexdigest()[:6]


def expected_keys() -> set[str]:
    keys: set[str] = set()
    ui = UI.read_text(encoding="utf-8")
    m = re.search(r"PHONEME_TTS_TEXT[^=]*=\s*\{(.*?)\};", ui, re.S)
    for _, text in re.findall(r'"([^"]+)":\s*"([^"]+)"', m.group(1) if m else ""):
        keys.add(f"p:{text}")
    ph = PHONICS.read_text(encoding="utf-8")
    for m in re.finditer(r"example:\s*\{\s*word:\s*'([^']+)'", ph):
        keys.add(f"w:{m.group(1).strip().lower()}")
    ex = EXAMPLES.read_text(encoding="utf-8")
    m = re.search(
        r"PHONEME_QUIZ_EXAMPLES: Record<string, PhonemeQuizExampleRow\[\]> = (\{.*\});",
        ex,
        re.S,
    )
    if m:
        for rows in json.loads(m.group(1)).values():
            for row in rows:
                keys.add(f"w:{str(row.get('word', '')).strip().lower()}")
    if MINIMAL_PAIRS.is_file():
        mp = MINIMAL_PAIRS.read_text(encoding="utf-8")
        m2 = re.search(
            r"PHONEME_MINIMAL_PAIRS: Record<string, PhonemeMinimalPair> =\s*(\{.*\});",
            mp,
            re.S,
        )
        if m2:
            raw2 = re.sub(r",\s*\}", "\n}", m2.group(1))
            for row in json.loads(raw2).values():
                for field in ("word", "targetWord"):
                    w = str(row.get(field, "")).strip().lower()
                    if w:
                        keys.add(f"w:{w}")
    return keys


def main() -> int:
    errs: list[str] = []
    if not MANIFEST.is_file():
        print(f"FAIL missing manifest {MANIFEST}", file=sys.stderr)
        return 1
    text = MANIFEST.read_text(encoding="utf-8")
    m = re.search(r"PHONETICS_AUDIO[^=]*=\s*(\{.*\});", text, re.S)
    if not m:
        print("FAIL cannot parse PHONETICS_AUDIO", file=sys.stderr)
        return 1
    raw = re.sub(r",\s*\}", "\n}", m.group(1))
    manifest: dict[str, dict[str, str]] = json.loads(raw)

    keys = expected_keys()
    for key in sorted(keys - set(manifest)):
        errs.append(f"manifest missing {key}")
    for key in sorted(set(manifest) - keys):
        errs.append(f"manifest has unknown {key}")

    totals = {"us": 0.0, "uk": 0.0}
    named: dict[str, set[str]] = {"us": set(), "uk": set()}
    for key, pair in manifest.items():
        for accent in ("us", "uk"):
            fn = pair.get(accent, "")
            if not NAME_RE.match(fn):
                errs.append(f"{key} [{accent}] bad filename {fn!r}")
                continue
            named[accent].add(fn)
            path = BUILTIN / accent / fn
            if not path.is_file():
                errs.append(f"{key} [{accent}] missing file {fn}")
                continue
            expect = fn.rsplit("_", 1)[-1].removesuffix(".mp3")
            if hash6(path) != expect:
                errs.append(f"{key} [{accent}] hash mismatch {fn}")
            totals[accent] += path.stat().st_size

    for accent in ("us", "uk"):
        folder = BUILTIN / accent
        if not folder.is_dir():
            errs.append(f"missing builtin dir {folder}")
            continue
        extra = [p.name for p in folder.glob("ph_*.mp3") if p.name not in named[accent]]
        if extra:
            errs.append(f"orphan [{accent}] mp3: {extra[:5]}{'…' if len(extra) > 5 else ''}")

    print(
        f"Phonetics manifest: {len(manifest)} items; "
        f"US {totals['us'] / 1024:.1f} KB; UK {totals['uk'] / 1024:.1f} KB"
    )
    if errs:
        for e in errs:
            print(f"FAIL {e}", file=sys.stderr)
        return 1
    print("OK phonetics audio aligns with manifest")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

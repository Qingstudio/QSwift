#!/usr/bin/env python3
"""Build static/data/pack_challenge_100.json from ECDICT + CMUdict (+ enrichments)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pack_lib import (
    build_entries,
    extract_ecdict_lemmas,
    load_ecdict_rows,
    load_enrichments,
    write_pack,
)

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "static" / "data" / "pack_challenge_100.json"
ENRICH = Path(__file__).resolve().parent / "challenge_100_enrichments.json"
DECK_ID = "challenge_100"


def main() -> None:
    words = extract_ecdict_lemmas("cet4")[:100]
    ecdict = load_ecdict_rows(words)
    enrich = load_enrichments(ENRICH)
    words_data = build_entries(
        words, ecdict, enrich, deck_id=DECK_ID, id_prefix="c100"
    )
    if OUT.is_file():
        prev = json.loads(OUT.read_text(encoding="utf-8"))
        by_word = {w["word"]: w for w in prev.get("words", [])}
        for item in words_data:
            old = by_word.get(item["word"])
            if not old:
                continue
            for key in (
                "audioFile",
                "audioHash",
                "audioUrl",
                "audioFileUs",
                "audioHashUs",
                "audioUrlUs",
                "audioFileUk",
                "audioHashUk",
                "audioUrlUk",
            ):
                if old.get(key):
                    item[key] = old[key]
    write_pack(
        OUT,
        {
            "id": DECK_ID,
            "name": "100词闪电挑战包",
            "totalCount": 100,
            "isBuiltinOffline": True,
        },
        words_data,
    )
    print(f"wrote {OUT} ({len(words_data)} words)")


if __name__ == "__main__":
    main()
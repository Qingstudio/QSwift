#!/usr/bin/env python3
"""将 context_overlays 中的 example / rareMeanings 合并进 static/data 词包（不动音频字段）。

用法：
  python3 pipeline/apply_context_enrichment.py
  python3 pipeline/apply_context_enrichment.py --deck cet4_core [--dry-run]
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "static" / "data"
OVERLAY_DIR = ROOT / "pipeline" / "enrichments" / "context_overlays"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--deck", default=None, help="仅处理指定 meta.id")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    overlays = sorted(OVERLAY_DIR.glob("*.json")) if OVERLAY_DIR.is_dir() else []
    if not overlays:
        print("[skip] no context overlays")
        return 0

    for ov_path in overlays:
        ov = json.loads(ov_path.read_text(encoding="utf-8"))
        deck_id = str(ov.get("meta", {}).get("deckId") or ov_path.stem)
        if args.deck and deck_id != args.deck:
            continue
        pack_path = DATA / f"pack_{deck_id}.json"
        if not pack_path.is_file():
            print(f"[warn] missing pack for overlay {deck_id}")
            continue
        words_map: dict = ov.get("words") or {}
        if not words_map:
            continue
        data = json.loads(pack_path.read_text(encoding="utf-8"))
        touched = 0
        for item in data.get("words") or []:
            w = str(item.get("word") or "")
            extra = words_map.get(w) or words_map.get(w.lower())
            if not extra:
                continue
            if "example" in extra:
                item["example"] = extra["example"]
            if "rareMeanings" in extra:
                item["rareMeanings"] = extra["rareMeanings"]
            touched += 1
        print(f"[{deck_id}] merged {touched} words into {pack_path.name}")
        if not args.dry_run and touched:
            pack_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
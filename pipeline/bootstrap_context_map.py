#!/usr/bin/env python3
"""为词包生成离线 context 映射（无 LLM）：合规例句模板 + rare_senses 僻义。供 enrich_context --map 使用。"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

PIPE = Path(__file__).resolve().parent
sys.path.insert(0, str(PIPE))

from context_lib import rare_meaning_duplicates_main  # noqa: E402
from meaning_lib import clean_gloss, load_rare_senses  # noqa: E402

RARE_PATH = PIPE / "enrichments" / "rare_senses.json"

TEMPLATES = (
    "Students often see the word {w} in CET reading passages every single year.",
    "The word {w} appears frequently in college English exams across many provinces today.",
    "Many teachers note that {w} is common in CET listening and reading sections yearly.",
    "In practice tests, {w} often shows up in contexts that confuse even strong students.",
)


def meaning_zh_hint(meaning: str) -> str:
    body = meaning
    if ". " in meaning:
        body = meaning.split(". ", 1)[1]
    head = clean_gloss(body.split("；")[0].split(";")[0])
    head = re.sub(r"\[[^\]]*\]", "", head).strip()
    return head or "相关释义"


def rare_lines(word: str, meaning: str, rare_db: dict[str, dict]) -> list[str]:
    entry = rare_db.get(word.lower())
    if not entry:
        return []
    pos = str(entry.get("pos") or "v.").strip()
    if not pos.endswith("."):
        pos += "."
    glosses = [clean_gloss(g) for g in entry.get("rare") or [] if clean_gloss(g)][:2]
    if not glosses:
        return []
    line = f"{pos} {'；'.join(glosses)}"
    if rare_meaning_duplicates_main(line, meaning):
        return []
    return [line]


def build_map(pack: dict) -> dict[str, dict]:
    rare_db = load_rare_senses(RARE_PATH)
    out: dict[str, dict] = {}
    for idx, item in enumerate(pack.get("words") or []):
        w = str(item.get("word") or "")
        meaning = str(item.get("meaning") or "")
        if not w:
            continue
        tpl = TEMPLATES[idx % len(TEMPLATES)]
        en = tpl.format(w=w)
        zh = f"四六级真题语境中，{w} 常考查「{meaning_zh_hint(meaning)}」这一义项。"
        out[w] = {"example": {"en": en, "zh": zh}, "rareMeanings": rare_lines(w, meaning, rare_db)}
    return out


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("pack", type=Path)
    parser.add_argument("-o", "--out", type=Path, required=True)
    args = parser.parse_args()
    root = PIPE.parent
    pack_path = args.pack if args.pack.is_absolute() else root / args.pack
    data = json.loads(pack_path.read_text(encoding="utf-8"))
    blob = {"words": build_map(data)}
    out = args.out if args.out.is_absolute() else root / args.out
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(blob, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {len(blob['words'])} entries → {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
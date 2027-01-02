#!/usr/bin/env python3
"""Audit quiz option semantic conflicts in deck pack JSON files.

For every word the quiz options are [meaning] + 3 distractors. This tool
flags questions where options read too alike to answer unambiguously:

  1. duplicate options / distractor POS mismatch;
  2. repeated gloss token inside one meaning (e.g. "发生；发生");
  3. any pair of options sharing: normalized substring containment,
     2-char bigram overlap, exact gloss token, or a curated synonym group
     (see pack_lib.SYNONYM_GROUPS);
  4. two different words carrying the identical meaning text.

Usage:
    python3 pipeline/audit_distractors.py              # audit all built packs
    python3 pipeline/audit_distractors.py <pack.json>  # audit specific packs
Exits 1 when any conflict is found.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pack_lib import conflict_reason, gloss_tokens  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "static" / "data"
ALL_PACKS = [
    "pack_challenge_100.json",
    "pack_cet4_core.json",
    "pack_cet4_full.json",
    "pack_cet6_inc.json",
    "pack_cet6_full.json",
]


def gloss_of(meaning: str) -> str:
    return meaning.split(". ", 1)[-1].strip()


def pos_of(meaning: str) -> str:
    return meaning.split(".", 1)[0].strip() + "."


def audit_pack(data: dict, name: str) -> list[str]:
    issues: list[str] = []
    words = data.get("words", [])
    by_meaning: dict[str, list[str]] = {}
    for item in words:
        by_meaning.setdefault(str(item.get("meaning")), []).append(str(item.get("word")))

    for item in words:
        wid = f"{item.get('id')} {item.get('word')}"
        meaning = str(item.get("meaning"))
        distractors = [str(d) for d in item.get("distractors") or []]
        options = [meaning] + distractors

        toks = gloss_tokens(gloss_of(meaning))
        if len(toks) != len(set(toks)):
            issues.append(f"{wid}: repeated gloss token in meaning {meaning!r}")

        if len(set(options)) != len(options):
            issues.append(f"{wid}: duplicate option in {options!r}")

        for d in distractors:
            if pos_of(d) != pos_of(meaning):
                issues.append(f"{wid}: distractor POS mismatch {d!r} vs {meaning!r}")

        for i in range(len(options)):
            for j in range(i + 1, len(options)):
                a, b = options[i], options[j]
                reason = conflict_reason(gloss_of(a), gloss_of(b))
                if reason:
                    tag = "正解" if i == 0 else "干扰"
                    issues.append(f"{wid}: {tag}冲突 {a!r} vs {b!r} -> {reason}")

        for other_words in by_meaning.get(meaning, []):
            if other_words != item.get("word"):
                issues.append(f"{wid}: meaning identical to {other_words}: {meaning!r}")

    return [f"[{name}] {msg}" for msg in issues]


def main() -> int:
    paths = (
        [Path(a) for a in sys.argv[1:]]
        if len(sys.argv) > 1
        else [DATA / n for n in ALL_PACKS if (DATA / n).is_file()]
    )
    all_issues: list[str] = []
    for path in paths:
        data = json.loads(path.read_text(encoding="utf-8"))
        all_issues.extend(audit_pack(data, path.name))

    if all_issues:
        print(f"FAIL: {len(all_issues)} option conflicts found:", file=sys.stderr)
        for msg in all_issues:
            print(f"  - {msg}", file=sys.stderr)
        return 1
    print(f"OK {len(paths)} pack(s): no option conflicts")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

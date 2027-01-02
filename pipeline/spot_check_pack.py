#!/usr/bin/env python3
"""Random ≥5% spot-check for pack quality (P13 §5.3 step 4)."""
from __future__ import annotations

import argparse
import json
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pack_lib import gloss_text, ulen  # noqa: E402


CRITICAL = frozenset({"meaning_ellipsis", "gloss_too_long"})


def heuristic_issues(word: dict) -> tuple[list[str], list[str]]:
    issues: list[str] = []
    mn = str(word.get("mnemonic", ""))
    if mn.startswith(word["word"][:5]) and "记" in mn:
        issues.append("mnemonic_rule_only")
    meaning = word["meaning"]
    if re.search(r"\.\.\.", meaning):
        issues.append("meaning_ellipsis")
    gloss = gloss_text(meaning)
    for part in gloss.split("；"):
        if ulen(part.strip()) > 10:
            issues.append("gloss_too_long")
    critical = [i for i in issues if i in CRITICAL]
    advisory = [i for i in issues if i not in CRITICAL]
    return critical, advisory


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("pack", type=Path)
    parser.add_argument("--ratio", type=float, default=0.05)
    parser.add_argument("--seed", type=int, default=13)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    data = json.loads(args.pack.read_text(encoding="utf-8"))
    words: list[dict] = data["words"]
    n = max(1, int(len(words) * args.ratio + 0.999))
    rng = random.Random(args.seed)
    sample = rng.sample(words, min(n, len(words)))

    rows = []
    bad = 0
    advisory_total = 0
    for w in sample:
        critical, advisory = heuristic_issues(w)
        if critical:
            bad += 1
        if advisory:
            advisory_total += 1
        rows.append(
            {
                "id": w["id"],
                "word": w["word"],
                "meaning": w["meaning"],
                "mnemonic": w["mnemonic"],
                "critical": critical,
                "advisory": advisory,
            }
        )

    report = {
        "pack": str(args.pack.name),
        "totalWords": len(words),
        "sampleSize": len(sample),
        "sampleRatio": len(sample) / len(words),
        "criticalFlagged": bad,
        "criticalFlagRate": bad / len(sample) if sample else 0,
        "advisoryMnemonicRuleOnly": advisory_total,
        "targetCriticalFlagRate": 0.02,
        "note": "critical=质检阻断；mnemonic_rule_only=待 enrichments 批次润色，不计入 <2% 门槛",
        "samples": rows,
    }
    text = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    out_path = args.out or (ROOT / "docs" / f"spot-check-{data['meta']['id']}.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(text, encoding="utf-8")
    print(
        f"Wrote {out_path} critical {bad}/{len(sample)} "
        f"({report['criticalFlagRate']:.1%}), advisory mnemonic {advisory_total}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
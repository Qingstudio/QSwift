"""把 enrichments/batches/ 里的精修助记写回 static/data 词包，并清理兜底垃圾。

用法：python3 pipeline/apply_batch_mnemonics.py [--dry-run]

规则：
1. 助记形如「单词前几个字母 + 记 + 中文」（如 issu记发布 / be记是）的兜底垃圾 → 置空。
2. batches 里 mnemonic 非空的词条 → 用精修助记覆盖词包对应词条。
3. 其余（morphemeHint 压缩出的真词根助记）保持不动。
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "static" / "data"
BATCHES = ROOT / "pipeline" / "enrichments" / "batches"

# 「X记Y」兜底格式：1-6 个字母开头 + 「记」+ 中文释义开头。
FALLBACK_RE = re.compile(r"^[A-Za-z]{1,6}记[\u4e00-\u9fff]")


def load_batch_mnemonics() -> dict[str, str]:
    out: dict[str, str] = {}
    for f in sorted(BATCHES.glob("*/*.json")):
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        for w, info in (data.get("words") or {}).items():
            mn = str((info or {}).get("mnemonic") or "").strip()
            if mn and w not in out:
                out[w] = mn
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="只统计不写回")
    args = parser.parse_args()

    batch = load_batch_mnemonics()
    print(f"[load] batch mnemonics: {len(batch)}")

    total_cleared = 0
    total_updated = 0
    for pack_path in sorted(DATA.glob("pack_*.json")):
        if pack_path.name == "pack_challenge_100.json":
            print(f"[{pack_path.name}] 跳过（独立精修包，由 challenge_100_enrichments.json 管理）")
            continue
        data = json.loads(pack_path.read_text(encoding="utf-8"))
        cleared = updated = 0
        for item in data.get("words") or []:
            w = str(item.get("word") or "")
            mn = str(item.get("mnemonic") or "").strip()
            if mn and FALLBACK_RE.match(mn):
                item["mnemonic"] = ""
                cleared += 1
            refined = batch.get(w)
            if refined:
                if item.get("mnemonic") != refined:
                    item["mnemonic"] = refined
                    updated += 1
        if cleared or updated:
            print(f"[{pack_path.name}] 清理兜底 {cleared} 条, 写入精修 {updated} 条")
        total_cleared += cleared
        total_updated += updated
        if not args.dry_run and (cleared or updated):
            pack_path.write_text(
                json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )

    print(f"[done] 共清理 {total_cleared} 条兜底助记, 写入 {total_updated} 条精修助记"
          + ("（dry-run 未写盘）" if args.dry_run else ""))


if __name__ == "__main__":
    main()

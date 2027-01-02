#!/usr/bin/env python3
"""Validate deck pack JSON (challenge_100 legacy + four CET stage-2 packs).

Usage:
    python3 pipeline/validate_pack.py                 # validate all built packs
    python3 pipeline/validate_pack.py <pack.json>     # validate one pack
Exits 1 on failure.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from context_lib import validate_word_example, validate_word_rare_meanings  # noqa: E402
DATA = ROOT / "static" / "data"

IPA_RE = re.compile(r"^/.+/$")
LEGACY_ID_RE = re.compile(r"^c100_\d{4}$")
PLACEHOLDER_RE = re.compile(r"释义待补|待补全|TODO", re.I)

CET_PACKS = ["pack_cet4_core.json", "pack_cet4_full.json", "pack_cet6_inc.json", "pack_cet6_full.json"]
ALL_PACKS = CET_PACKS + ["pack_challenge_100.json"]


def calc_threshold_ms(word: str) -> int:
    length = len(re.sub(r"[^a-zA-Z]", "", word))
    raw = 3600 + max(0, length - 5) * 180
    return min(5400, raw)


def meaning_pos_prefix(meaning: str) -> str:
    return meaning.split(".", 1)[0].strip() + "."


def placeholder_hits(*texts: str) -> list[str]:
    return [t for t in texts if t and PLACEHOLDER_RE.search(t)]


def validate_common(item: dict, idx: int) -> list[str]:
    errs: list[str] = []
    wid = item.get("id", f"#{idx}")
    for key in ("id", "deckId", "word", "syllables", "stressIndex", "ipa", "meaning", "distractors", "mnemonic", "thresholdMs"):
        if key not in item:
            errs.append(f"{wid}: missing {key}")
    word = str(item.get("word", ""))
    syls = item.get("syllables") or []
    if "".join(syls).lower() != word.lower():
        errs.append(f"{wid}: syllables must concatenate to word")
    si = item.get("stressIndex")
    if isinstance(si, int) and syls and not (0 <= si < len(syls)):
        errs.append(f"{wid}: stressIndex out of range")
    for key in ("ipa", "ipaUs", "ipaUk"):
        if key in item and item.get(key) and not IPA_RE.match(str(item[key])):
            errs.append(f"{wid}: {key} must be wrapped in /.../")
    meaning = str(item.get("meaning", ""))
    if placeholder_hits(meaning):
        errs.append(f"{wid}: placeholder in meaning")
    if ". " not in meaning:
        errs.append(f"{wid}: meaning must be POS. gloss")
    pos = meaning_pos_prefix(meaning) if ". " in meaning else ""
    dist = item.get("distractors")
    if not isinstance(dist, list) or len(dist) != 3:
        errs.append(f"{wid}: distractors must be array of 3")
    else:
        if len(set(dist)) < 3:
            errs.append(f"{wid}: distractors must be unique")
        for d in dist:
            if placeholder_hits(str(d)):
                errs.append(f"{wid}: placeholder in distractor {d!r}")
            if pos and meaning_pos_prefix(str(d)) != pos:
                errs.append(f"{wid}: distractor wrong POS {d!r}")
            if d == meaning:
                errs.append(f"{wid}: distractor duplicates meaning")
    if placeholder_hits(str(item.get("mnemonic", ""))):
        errs.append(f"{wid}: placeholder in mnemonic")
    if len(str(item.get("mnemonic", ""))) > 25:
        errs.append(f"{wid}: mnemonic >25 chars")
    if item.get("thresholdMs") != calc_threshold_ms(word):
        errs.append(f"{wid}: thresholdMs mismatch")
    errs.extend(validate_word_example(item))
    errs.extend(validate_word_rare_meanings(item))
    return errs


def validate_cet_pack(data: dict) -> list[str]:
    errs: list[str] = []
    meta = data.get("meta", {})
    deck_id = meta.get("id", "")
    words = data.get("words", [])
    roots = data.get("roots", {})
    if meta.get("totalCount") != len(words):
        errs.append(f"meta.totalCount {meta.get('totalCount')} != words {len(words)}")
    seen: set[str] = set()
    for idx, item in enumerate(words):
        wid = item.get("id", f"#{idx}")
        errs.extend(validate_common(item, idx))
        word = str(item.get("word", "")).lower()
        if item.get("id") != word:
            errs.append(f"{wid}: id must equal normalized lemma {word!r}")
        if word in seen:
            errs.append(f"{wid}: duplicate word")
        seen.add(word)
        if item.get("deckId") != deck_id:
            errs.append(f"{wid}: deckId must be {deck_id}")
        if not item.get("ipaUs") or not item.get("ipaUk"):
            errs.append(f"{wid}: missing dual IPA")
        exam = item.get("examMeaning") or {}
        if not exam.get("text") or not exam.get("glosses"):
            errs.append(f"{wid}: missing examMeaning")
        if not item.get("fullMeanings"):
            errs.append(f"{wid}: missing fullMeanings")
        else:
            for grp in item.get("fullMeanings") or []:
                for g in grp.get("glosses") or []:
                    if placeholder_hits(str(g)):
                        errs.append(f"{wid}: placeholder in fullMeanings gloss {g!r}")
        exam = item.get("examMeaning") or {}
        for g in exam.get("glosses") or []:
            if placeholder_hits(str(g)):
                errs.append(f"{wid}: placeholder in examMeaning {g!r}")
        note = str(item.get("etymologyNote") or "")
        if len(note) > 50:
            errs.append(f"{wid}: etymologyNote >50 chars")
        rid = item.get("rootId")
        if rid and rid in roots and word not in roots[rid].get("words", []):
            errs.append(f"{wid}: rootId {rid} missing from roots index")
    for root_id, entry in roots.items():
        members = entry.get("words", [])
        if len(members) < 2:
            errs.append(f"root {root_id}: must contain >=2 words")
        if entry.get("root") != root_id or not entry.get("meaning"):
            errs.append(f"root {root_id}: malformed entry")
        for wid in members:
            if wid not in seen:
                errs.append(f"root {root_id}: word {wid} not in pack")
    return errs


def validate_legacy_pack(data: dict) -> list[str]:
    errs: list[str] = []
    words = data.get("words", [])
    if data.get("meta", {}).get("totalCount") != len(words):
        errs.append("totalCount mismatch")
    for idx, item in enumerate(words):
        errs.extend(validate_common(item, idx))
        expect = f"c100_{idx + 1:04d}"
        if item.get("id") != expect or not LEGACY_ID_RE.match(str(item.get("id"))):
            errs.append(f"word {idx}: id {item.get('id')!r} expected {expect}")
    return errs


def validate_file(path: Path) -> list[str]:
    data = json.loads(path.read_text(encoding="utf-8"))
    deck_id = data.get("meta", {}).get("id", "")
    if deck_id == "challenge_100":
        return validate_legacy_pack(data)
    if deck_id in {"cet4_core", "cet4_full", "cet6_inc", "cet6_full", "kaoyan_full"}:
        return validate_cet_pack(data)
    return [f"unknown deck id {deck_id!r}"]


def main() -> int:
    paths = [Path(a) for a in sys.argv[1:]] if len(sys.argv) > 1 else [DATA / n for n in ALL_PACKS]
    failed = False
    for path in paths:
        if not path.is_file():
            print(f"missing pack: {path}", file=sys.stderr)
            failed = True
            continue
        errs = validate_file(path)
        if errs:
            failed = True
            print(f"FAIL {path} ({len(errs)} issues):", file=sys.stderr)
            for e in errs[:40]:
                print(f"  - {e}", file=sys.stderr)
            if len(errs) > 40:
                print(f"  ... and {len(errs) - 40} more", file=sys.stderr)
        else:
            print(f"OK {path.name}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Build the four CET-4/6 progressive packs + kaoyan pack (stage 2 pipeline).

Packs:
    pack_cet4_core.json  CET-4 核心高频     (~1,800 words, top slice by exam frequency)
    pack_cet4_full.json  CET-4 考纲全量     (~4,500 words)
    pack_cet6_inc.json   CET-6 进阶增量     (~1,800 words, strictly CET-6 minus CET-4)
    pack_cet6_full.json  CET-6 完整词库     (~6,000 words, CET-4 + CET-6)
    pack_kaoyan_full.json 考研考纲全量      (~5,000 words, 2027 大纲口径)

Sources: ECDICT (MIT), ipa-dict (MIT), Wiktionary / kaikki.org Wiktextract (CC BY-SA 4.0).
See DATA_SOURCES.md and pipeline/raw/SOURCES.md for attribution.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from distractor_lib import generate_distractors
from ipa_lib import IpaResolver, load_ecdict_phonetics
from meaning_lib import (
    _parse_ecdict_translation,
    apply_meaning_override,
    build_exam_meaning,
    load_kylebing_groups,
    load_meaning_overrides,
    load_rare_senses,
    merge_full_meanings,
)
from root_lib import (
    build_morpheme_data,
    load_etymology_notes,
    load_kaikki_etymology,
    load_morpheme_overrides,
)
from sources import ensure_source, resolve_path
from sources.kaikki_stream import OUT_PATH as KAIKKI_FILTERED, main as kaikki_stream_main
from syllable_lib import calc_threshold_ms, syllabify

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "static" / "data"
RAW_DIR = Path(__file__).resolve().parent / "raw"
ENRICH_DIR = Path(__file__).resolve().parent / "enrichments"

KB_CET4 = RAW_DIR / "kylebing_cet4.jsonl"
KB_CET6 = RAW_DIR / "kylebing_cet6.jsonl"
KB_KAOYAN = RAW_DIR / "kylebing_kaoyan.jsonl"

CORE_SIZE = 1800

PACK_SPECS = [
    {
        "id": "cet4_core",
        "name": "CET-4 核心高频",
        "file": "pack_cet4_core.json",
        "tier": "cet4_core",
        "description": "四级考纲按 BNC/COCA 综合词频截取的高频核心词",
    },
    {
        "id": "cet4_full",
        "name": "CET-4 考纲全量",
        "file": "pack_cet4_full.json",
        "tier": "cet4_full",
        "description": "四级考纲全部词汇",
    },
    {
        "id": "cet6_inc",
        "name": "CET-6 进阶增量",
        "file": "pack_cet6_inc.json",
        "tier": "cet6_inc",
        "description": "严格剔除全部四级词后的六级纯新增词汇",
    },
    {
        "id": "cet6_full",
        "name": "CET-6 完整词库",
        "file": "pack_cet6_full.json",
        "tier": "cet6_full",
        "description": "四级 + 六级完整考纲词库",
    },
    {
        "id": "kaoyan_full",
        "name": "考研考纲全量",
        "file": "pack_kaoyan_full.json",
        "tier": "kaoyan_full",
        "description": "考研英语考纲全部词汇",
    },
]


def compute_pack_word_sets(
    k4_words: list[str],
    k6_words: list[str],
    ky_words: list[str] | None = None,
) -> dict[str, list[str]]:
    """四六级分层词集（严格去重）：cet6_inc 与 cet4_full 零交集。

    kaoyan_full 为考研词表独立全量（与四六级大规模重叠属预期，不去重——
    考研用户需要完整大纲覆盖，见 pack_kaoyan_full）。
    """
    k4_set, k6_set = set(k4_words), set(k6_words)
    cet6_inc = k6_set - k4_set
    cet6_full = k4_set | k6_set
    out = {
        "cet4_full": sorted(k4_set),
        "cet6_inc": sorted(cet6_inc),
        "cet6_full": sorted(cet6_full),
    }
    if ky_words is not None:
        out["kaoyan_full"] = sorted(set(ky_words))
    return out


def select_core_words(
    k4_words: list[str], rank_map: dict[str, int], size: int = CORE_SIZE
) -> list[str]:
    """按综合词频升序截取 CET-4 核心高频。"""
    return sorted(k4_words, key=lambda w: (rank_map.get(w, 600_000), w))[:size]


def load_kb_words(path: Path) -> list[str]:
    seen: set[str] = set()
    order: list[str] = []
    alpha = re.compile(r"^[a-z]+$")
    with path.open(encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                continue
            w = str(obj.get("word") or "").strip().lower()
            if not alpha.match(w) or w in seen:
                continue
            seen.add(w)
            order.append(w)
    return order


def parse_freq(row: dict[str, str]) -> int:
    try:
        bnc = int(row.get("bnc") or 0)
    except ValueError:
        bnc = 0
    try:
        frq = int(row.get("frq") or 0)
    except ValueError:
        frq = 0
    vals = [v for v in (bnc, frq) if v > 0]
    if not vals:
        return 600_000
    score = sum(vals) / len(vals)
    if len(vals) == 1:
        score += 30_000
    return int(score)


def load_prev_syllables() -> dict[str, tuple[list[str], int]]:
    """Harvest already-reviewed syllables/stress from existing packs when available."""
    out: dict[str, tuple[list[str], int]] = {}
    for name in ("pack_cet4_core.json", "pack_cet6_full.json", "pack_cet6_core.json"):
        p = DATA / name
        if not p.is_file():
            continue
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        for item in data.get("words") or []:
            w = str(item.get("word") or "").lower()
            syl = item.get("syllables") or []
            if w and syl and "".join(syl).lower() == w and w not in out:
                out[w] = (syl, int(item.get("stressIndex") or 0))
    return out


def make_mnemonic(word: str, hint: str, glosses: list[str]) -> str:
    """由词根拆解 hint 压缩出助记；无 hint 时不生成兜底（宁缺毋滥）。

    旧版兜底 `{word[:4]}记{gloss}`（如「issu记发布」）只是把单词和释义
    原样复述一遍，没有任何记忆价值，已废弃。
    """
    if hint:
        compact = re.sub(r"[（(]", "", hint)
        compact = re.sub(r"[）)]", "", compact)
        compact = compact.replace(" ", "").replace("→", "=")
        if len(compact) <= 25:
            return compact
    return ""


def load_batch_mnemonics() -> dict[str, str]:
    """加载 enrichments/batches/ 下精修批次里的助记（旧管线遗留模板）。

    批次覆盖全部词条；仅 mnemonic 字段非空的条目视为有效精修。
    """
    out: dict[str, str] = {}
    batches_dir = ENRICH_DIR / "batches"
    for f in sorted(batches_dir.glob("*/*.json")):
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        for w, info in (data.get("words") or {}).items():
            mn = str((info or {}).get("mnemonic") or "").strip()
            if mn and w not in out:
                out[w] = mn
    return out


def ensure_kaikki() -> dict[str, dict]:
    if not KAIKKI_FILTERED.is_file() or KAIKKI_FILTERED.stat().st_size == 0:
        try:
            src = resolve_path("kaikki")
        except FileNotFoundError:
            print("[warn] kaikki source not cached; etymology source-language hints skipped")
            return {}
        print(f"[kaikki] filtering {src.name} (streaming line-by-line) ...")
        kaikki_stream_main(["--source", str(src), "--out", str(KAIKKI_FILTERED)])
    return load_kaikki_etymology(KAIKKI_FILTERED)


def build_master_entries(words: list[str]) -> tuple[dict[str, dict], dict[str, dict]]:
    """Build all word-level fields except distractors (which are pack-pool dependent)."""
    words_set = set(words)
    print(f"[1/5] loading ECDICT rows for {len(words_set)} target words ...")
    ecdict = load_ecdict_phonetics(words_set)
    missing_ecdict = [w for w in words if w not in ecdict]
    if missing_ecdict:
        print(f"  [warn] {len(missing_ecdict)} words missing from ECDICT: {missing_ecdict[:10]}")

    print("[2/5] loading KyleBing structured translations ...")
    kb_groups = load_kylebing_groups([KB_CET4, KB_CET6, KB_KAOYAN])

    print("[3/5] resolving dual IPA (ipa-dict -> ECDICT -> espeak-ng) ...")
    ipa = IpaResolver(ecdict)
    rare_map = load_rare_senses(ENRICH_DIR / "rare_senses.json")
    meaning_overrides = load_meaning_overrides(ENRICH_DIR / "meaning_overrides.json")
    prev_syllables = load_prev_syllables()

    master: dict[str, dict] = {}
    for i, w in enumerate(words):
        row = ecdict.get(w) or {}
        ecdict_groups = _parse_ecdict_translation(row.get("translation") or "")
        full = merge_full_meanings(ecdict_groups, kb_groups.get(w) or [])
        full = apply_meaning_override(full, meaning_overrides.get(w))
        if not full:
            raise SystemExit(
                f"no usable meanings for {w!r}; add enrichments/meaning_overrides.json or fix ECDICT parse"
            )
        rare = rare_map.get(w)
        exam = build_exam_meaning(full, rare)
        ipa_us, ipa_uk = ipa.resolve(w)
        if w in prev_syllables:
            syllables, stress = prev_syllables[w]
        else:
            syllables, stress = syllabify(w)
        master[w] = {
            "word": w,
            "lemma": w,
            "syllables": syllables,
            "stressIndex": stress,
            "ipa": ipa_us,
            "ipaUs": ipa_us,
            "ipaUk": ipa_uk,
            "meaning": exam["text"],
            "examMeaning": exam,
            "fullMeanings": full,
            "thresholdMs": calc_threshold_ms(w),
            "rank": parse_freq(row),
        }
        if (i + 1) % 1500 == 0:
            print(f"  ... {i + 1}/{len(words)}")

    print("[4/5] extracting morpheme hints / root families / etymology notes ...")
    kaikki = ensure_kaikki()
    overrides = load_morpheme_overrides(ENRICH_DIR / "morpheme_overrides.json")
    notes = load_etymology_notes(ENRICH_DIR / "etymology_notes.json")
    batch_mnemonics = load_batch_mnemonics()
    print(f"  batch mnemonics: {len(batch_mnemonics)}")
    gloss_map = {
        w: (master[w]["fullMeanings"][0]["glosses"] if master[w]["fullMeanings"] else master[w]["examMeaning"]["glosses"])
        for w in words
    }
    morpheme, roots_index = build_morpheme_data(
        words=words,
        gloss_map=gloss_map,
        overrides=overrides,
        etymology_notes=notes,
        kaikki=kaikki,
    )
    for w in words:
        info = morpheme[w]
        hint = info.get("morphemeHint") or ""
        master[w]["morphemeHint"] = hint
        master[w]["rootId"] = info.get("rootId") or ""
        master[w]["etymologyNote"] = info.get("etymologyNote") or ""
        # 助记优先级：batches 精修 > 词根 hint 压缩 > 空（不生成兜底垃圾）
        master[w]["mnemonic"] = (
            batch_mnemonics.get(w) or make_mnemonic(w, hint, master[w]["examMeaning"]["glosses"])
        )
    print(f"  morpheme hints: {sum(1 for w in words if master[w]['morphemeHint'])} / {len(words)}")
    print(f"  root families (union): {len(roots_index)}")
    return master, roots_index


def pack_roots(words_order: list[str], master: dict[str, dict]) -> dict[str, dict]:
    by_root: dict[str, list[str]] = {}
    for w in words_order:
        rid = master[w].get("rootId") or ""
        if rid:
            by_root.setdefault(rid, []).append(w)
    out: dict[str, dict] = {}
    for rid in sorted(by_root):
        members = by_root[rid]
        if len(members) < 2:
            continue
        entry = _ROOT_MEANINGS.get(rid, "")
        out[rid] = {
            "root": rid,
            "meaning": entry,
            "words": members,
        }
    return out


_ROOT_MEANINGS: dict[str, str] = {}


def _collect_root_meanings() -> None:
    from root_lib import ROOT_TABLE

    for root_id, _variants, meaning, _origin in ROOT_TABLE:
        _ROOT_MEANINGS.setdefault(root_id, meaning)
    overrides = load_morpheme_overrides(ENRICH_DIR / "morpheme_overrides.json")
    for ov in overrides.values():
        rid = str(ov.get("rootId") or "").strip()
        rm = str(ov.get("rootMeaning") or "").strip()
        if rid and rm:
            _ROOT_MEANINGS.setdefault(rid, rm)


def build_pack(spec: dict, words: list[str], master: dict[str, dict]) -> dict:
    ordered = sorted(words, key=lambda w: (master[w]["rank"], w))
    dist_entries = [
        {
            "word": w,
            "pos": master[w]["examMeaning"]["pos"],
            "glosses": master[w]["examMeaning"]["glosses"],
            "meaning": master[w]["meaning"],
            "rank": master[w]["rank"],
        }
        for w in ordered
    ]
    print(f"[5/5] {spec['id']}: generating distractors for {len(ordered)} words ...")
    dist_map = generate_distractors(dist_entries)

    entries: list[dict] = []
    for w in ordered:
        m = master[w]
        dist = dist_map[w]
        if len(dist) != 3 or len(set(dist)) != 3:
            raise SystemExit(f"bad distractors for {w}: {dist}")
        entry = {
            "id": w,
            "lemma": m["lemma"],
            "deckId": spec["id"],
            "word": m["word"],
            "syllables": m["syllables"],
            "stressIndex": m["stressIndex"],
            "ipa": m["ipa"],
            "ipaUs": m["ipaUs"],
            "ipaUk": m["ipaUk"],
            "meaning": m["meaning"],
            "examMeaning": m["examMeaning"],
            "fullMeanings": m["fullMeanings"],
            "distractors": dist,
            "mnemonic": m["mnemonic"],
            "morphemeHint": m["morphemeHint"],
            "rootId": m["rootId"],
            "etymologyNote": m["etymologyNote"],
            "thresholdMs": m["thresholdMs"],
        }
        entries.append(entry)

    roots = pack_roots(ordered, master)
    meta = {
        "id": spec["id"],
        "name": spec["name"],
        "tier": spec["tier"],
        "description": spec["description"],
        "totalCount": len(entries),
        "rootCount": len(roots),
        "isBuiltinOffline": False,
    }
    return {"meta": meta, "roots": roots, "words": entries}


def verify_pack(pack: dict) -> None:
    meta, roots, entries = pack["meta"], pack["roots"], pack["words"]
    if meta["totalCount"] != len(entries):
        raise SystemExit(f"{meta['id']}: totalCount mismatch")
    ids = [e["id"] for e in entries]
    if len(ids) != len(set(ids)):
        raise SystemExit(f"{meta['id']}: duplicate word ids")
    for e in entries:
        if not e["ipaUs"].startswith("/") or not e["ipaUk"].startswith("/"):
            raise SystemExit(f"{e['word']}: missing dual IPA")
        if len(e["distractors"]) != 3 or not all(e["distractors"]):
            raise SystemExit(f"{e['word']}: empty distractor")
        pos = e["examMeaning"]["pos"]
        for d in e["distractors"]:
            if not d.startswith(pos + " "):
                raise SystemExit(f"{e['word']}: distractor POS mismatch: {d} vs {pos}")
            if d == e["meaning"]:
                raise SystemExit(f"{e['word']}: distractor equals meaning")
        if not e["fullMeanings"]:
            raise SystemExit(f"{e['word']}: missing fullMeanings")
        rid = e["rootId"]
        if rid and rid in roots and e["id"] not in roots[rid]["words"]:
            raise SystemExit(f"{e['word']}: root index missing word")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", nargs="+", choices=[s["id"] for s in PACK_SPECS], help="build subset")
    parser.add_argument("--skip-verify", action="store_true")
    args = parser.parse_args(argv)

    t0 = time.time()
    for name in ("ipa_us", "ipa_uk"):
        ensure_source(name)

    k4_list = load_kb_words(KB_CET4)
    k6_list = load_kb_words(KB_CET6)
    ky_list = load_kb_words(KB_KAOYAN)
    base_sets = compute_pack_word_sets(k4_list, k6_list, ky_list)
    union_words = sorted(set(base_sets["cet6_full"]) | set(base_sets["kaoyan_full"]))

    print(
        f"CET-4 full: {len(base_sets['cet4_full'])} | CET-6 inc (strict): "
        f"{len(base_sets['cet6_inc'])} | CET-6 full (union): {len(base_sets['cet6_full'])} | "
        f"kaoyan full: {len(base_sets['kaoyan_full'])}"
    )
    assert not (set(base_sets["cet4_full"]) & set(base_sets["cet6_inc"])), (
        "cet6 incremental overlaps CET-4"
    )

    _collect_root_meanings()
    master, _ = build_master_entries(union_words)

    # CET-4 core: top N by composite BNC/COCA frequency
    k4_core = select_core_words(base_sets["cet4_full"], {w: master[w]["rank"] for w in union_words})
    word_sets = {
        "cet4_core": k4_core,
        "cet4_full": base_sets["cet4_full"],
        "cet6_inc": base_sets["cet6_inc"],
        "cet6_full": base_sets["cet6_full"],
        "kaoyan_full": base_sets["kaoyan_full"],
    }

    selected = set(args.only or [s["id"] for s in PACK_SPECS])
    for spec in PACK_SPECS:
        if spec["id"] not in selected:
            continue
        pack = build_pack(spec, word_sets[spec["id"]], master)
        if not args.skip_verify:
            verify_pack(pack)
        out = DATA / spec["file"]
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(
            f"  wrote {out.name}: {len(pack['words'])} words, {len(pack['roots'])} root families, "
            f"{out.stat().st_size / 1e6:.1f} MB"
        )

    print(f"done in {time.time() - t0:.1f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

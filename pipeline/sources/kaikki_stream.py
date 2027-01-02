"""Streaming extractor for kaikki.org Wiktextract English JSONL.

Memory-safety contract: the English dump is multi-GB (hundreds of MB even gzipped),
so this script MUST read it line by line, pre-filter with an O(1) hash lookup against
the CET target word set, and only then parse the matched JSON line. Never json.load()
the whole file.

Usage:
    python3 pipeline/sources/kaikki_stream.py            # uses cache/kaikki_en.jsonl.gz
    python3 pipeline/sources/kaikki_stream.py --force
"""
from __future__ import annotations

import argparse
import gzip
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE_DIR = Path(__file__).resolve().parent / "cache"
SOURCE_PATH = CACHE_DIR / "kaikki_en.jsonl.gz"
OUT_PATH = CACHE_DIR / "kaikki_filtered.jsonl"
META_PATH = CACHE_DIR / "kaikki_filtered.meta.json"

WORD_MARKER = '"word": "'
WORD_RE = re.compile(r'"word"\s*:\s*"([^"]+)"')


def load_target_words(paths: list[Path] | None = None) -> set[str]:
    """Load the ~7,000 CET-4/6/kaoyan target lemmas from KyleBing raw JSONL files."""
    if paths is None:
        raw_dir = Path(__file__).resolve().parent.parent / "raw"
        paths = [
            raw_dir / "kylebing_cet4.jsonl",
            raw_dir / "kylebing_cet6.jsonl",
            raw_dir / "kylebing_kaoyan.jsonl",
        ]
    targets: set[str] = set()
    alpha = re.compile(r"^[a-z]+$")
    for path in paths:
        if not path.is_file():
            continue
        with path.open(encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                for src in (line,):
                    # cheap word probe before full parse
                    m = WORD_RE.search(src)
                    if not m:
                        continue
                    w = m.group(1).strip().lower()
                    if alpha.match(w):
                        targets.add(w)
    return targets


def compact_record(rec: dict) -> dict:
    """Keep only the lightweight etymology / morphology fields we consume."""
    out: dict = {"pos": rec.get("pos")}
    word = str(rec.get("word") or "").strip().lower()
    if word:
        out["word"] = word
    eth = (rec.get("etymology_text") or "").strip()
    if eth:
        out["etymology_text"] = eth[:600]

    tpls = rec.get("etymology_templates") or []
    if tpls:
        names = []
        for t in tpls[:6]:
            if isinstance(t, dict) and t.get("name"):
                names.append(str(t["name"]))
        if names:
            out["etymology_templates"] = names

    senses = rec.get("senses") or []
    glosses: list[str] = []
    for s in senses[:6]:
        if not isinstance(s, dict):
            continue
        for g in (s.get("glosses") or [])[:2]:
            g = str(g).strip()
            if g and g not in glosses:
                glosses.append(g[:160])
    if glosses:
        out["glosses"] = glosses[:4]

    derived = [str(x).split(" ")[0].strip().lower() for x in (rec.get("derived") or [])[:20]]
    related = [str(x).split(" ")[0].strip().lower() for x in (rec.get("related") or [])[:20]]
    derived = [x for x in derived if x]
    related = [x for x in related if x]
    if derived:
        out["derived"] = derived
    if related:
        out["related"] = related

    sounds = rec.get("sounds") or []
    ipas = []
    for snd in sounds[:4]:
        if isinstance(snd, dict) and snd.get("ipa"):
            ipas.append(str(snd["ipa"]))
    if ipas:
        out["ipa"] = ipas

    forms = rec.get("forms") or []
    if forms:
        out["forms"] = [
            str(f.get("form")) for f in forms[:8] if isinstance(f, dict) and f.get("form")
        ]
    return out


def stream_filter(source: Path, out_path: Path, targets: set[str]) -> dict:
    """Stream source line by line, keep records whose headword is in targets."""
    start = time.time()
    lines = 0
    matched = 0
    found_words: set[str] = set()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    opener = gzip.open if source.suffix == ".gz" else open
    with opener(source, "rt", encoding="utf-8", errors="replace") as src, out_path.open(
        "w", encoding="utf-8"
    ) as dst:
        for line in src:
            lines += 1
            if lines % 250_000 == 0:
                print(
                    f"  scanned {lines:,} lines | matched {matched:,} records | "
                    f"{len(found_words):,}/{len(targets):,} words | {time.time() - start:.0f}s",
                    flush=True,
                )
            idx = line.find(WORD_MARKER)
            if idx < 0:
                continue
            end = line.find('"', idx + len(WORD_MARKER))
            if end < 0:
                continue
            word = line[idx + len(WORD_MARKER) : end].lower()
            if word not in targets:
                continue
            try:
                rec = json.loads(line)
            except json.JSONDecodeError:
                continue
            compact = compact_record(rec)
            compact["word"] = word
            dst.write(json.dumps(compact, ensure_ascii=False) + "\n")
            matched += 1
            found_words.add(word)
    meta = {
        "source": str(source),
        "targets": len(targets),
        "words_found": len(found_words),
        "records": matched,
        "lines_scanned": lines,
        "seconds": round(time.time() - start, 1),
    }
    META_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return meta


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=SOURCE_PATH)
    parser.add_argument("--out", type=Path, default=OUT_PATH)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)

    if not args.source.is_file():
        print(f"missing kaikki source: {args.source}", file=sys.stderr)
        return 1
    if args.out.is_file() and args.out.stat().st_size > 0 and not args.force:
        print(f"[skip] filtered cache exists: {args.out} ({args.out.stat().st_size / 1e6:.1f} MB)")
        return 0

    targets = load_target_words()
    print(f"streaming {args.source.name} against {len(targets)} target lemmas ...")
    meta = stream_filter(args.source, args.out, targets)
    print(
        f"done: {meta['records']:,} records for {meta['words_found']:,}/{meta['targets']:,} words "
        f"in {meta['seconds']}s -> {args.out}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

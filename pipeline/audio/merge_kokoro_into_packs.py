#!/usr/bin/env python3
"""把 dist/releases/kokoro 下已合成的 Kokoro mp3 元数据回写进词包 JSON。

与 100 词闪电包同源：synth_challenge_100.py · af_heart / bf_emma · 44.1kHz / 48kbps。

分层词包共用同词录音目录：
  cet4_core  → kokoro/cet4_full/{us,uk}
  cet6_full  → 先试 cet6_inc，再 cet4_full

用法：
  python3 pipeline/audio/merge_kokoro_into_packs.py
  python3 pipeline/audio/merge_kokoro_into_packs.py --packs cet4_core,cet4_full --dry-run
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
STATIC_DATA = ROOT / "static" / "data"
DEFAULT_RELEASES = ROOT / "dist" / "releases"

FILENAME_RE = re.compile(r"^(.+)_([a-f0-9]{6})\.mp3$", re.I)

PACK_SOURCES: dict[str, list[str]] = {
    "cet4_core": ["cet4_full"],
    "cet4_full": ["cet4_full"],
    "cet6_inc": ["cet6_inc"],
    "cet6_full": ["cet6_inc", "cet4_full"],
    "kaoyan_full": ["kaoyan_full"],
}


def load_kokoro_index(releases_root: Path) -> dict[tuple[str, str], dict[str, tuple[str, str]]]:
    """(source_pack, accent) → { wordId: (filename, hash6) }"""
    cache: dict[tuple[str, str], dict[str, tuple[str, str]]] = {}
    kokoro_root = releases_root / "kokoro"
    if not kokoro_root.is_dir():
        return cache
    for pack_dir in kokoro_root.iterdir():
        if not pack_dir.is_dir():
            continue
        pack_id = pack_dir.name
        for accent_dir in pack_dir.iterdir():
            if not accent_dir.is_dir():
                continue
            accent = accent_dir.name
            idx: dict[str, tuple[str, str]] = {}
            for p in accent_dir.glob("*.mp3"):
                m = FILENAME_RE.match(p.name)
                if not m:
                    continue
                idx[m.group(1)] = (p.name, m.group(2).lower())
            cache[(pack_id, accent)] = idx
    return cache


def lookup_audio(
    word_id: str,
    accent: str,
    sources: list[str],
    index: dict[tuple[str, str], dict[str, tuple[str, str]]],
) -> tuple[str, str, str] | None:
    for pack_id in sources:
        hit = index.get((pack_id, accent), {}).get(word_id)
        if hit:
            return pack_id, hit[0], hit[1]
    return None


def merge_pack(
    pack_id: str,
    index: dict[tuple[str, str], dict[str, tuple[str, str]]],
    *,
    dry_run: bool,
    write_rel_urls: bool,
) -> dict[str, int]:
    pack_path = STATIC_DATA / f"pack_{pack_id}.json"
    if not pack_path.is_file():
        raise SystemExit(f"pack not found: {pack_path}")
    sources = PACK_SOURCES.get(pack_id, [pack_id])
    data = json.loads(pack_path.read_text(encoding="utf-8"))
    words: list[dict[str, Any]] = data.get("words", [])
    stats = {"us": 0, "uk": 0, "missing_us": 0, "missing_uk": 0}

    for w in words:
        wid = w["id"]
        for accent, file_key, hash_key, url_key in (
            ("us", "audioFileUs", "audioHashUs", "audioUrlUs"),
            ("uk", "audioFileUk", "audioHashUk", "audioUrlUk"),
        ):
            hit = lookup_audio(wid, accent, sources, index)
            if not hit:
                stats[f"missing_{accent}"] += 1
                continue
            source_pack, filename, h6 = hit
            w[file_key] = filename
            w[hash_key] = h6
            if accent == "us":
                w["audioFile"] = filename
                w["audioHash"] = h6
            if write_rel_urls:
                rel = f"kokoro/{source_pack}/{accent}/{filename}"
                w[url_key] = rel
                if accent == "us":
                    w["audioUrl"] = rel
            stats[accent] += 1

    if not dry_run:
        pack_path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    return stats


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--packs",
        default=",".join(PACK_SOURCES.keys()),
        help="逗号分隔词包 id",
    )
    parser.add_argument(
        "--releases",
        type=Path,
        default=DEFAULT_RELEASES,
        help="dist/releases 根目录",
    )
    parser.add_argument(
        "--no-rel-urls",
        action="store_true",
        help="不写 audioUrl*（仅回写 file/hash）",
    )
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    packs = [p.strip() for p in args.packs.split(",") if p.strip()]
    index = load_kokoro_index(args.releases)
    if not index:
        print(f"[merge] no kokoro index under {args.releases / 'kokoro'}", flush=True)

    for pack_id in packs:
        stats = merge_pack(
            pack_id,
            index,
            dry_run=args.dry_run,
            write_rel_urls=not args.no_rel_urls,
        )
        flag = " (dry-run)" if args.dry_run else ""
        print(
            f"[merge]{flag} {pack_id}: "
            f"us={stats['us']} uk={stats['uk']} "
            f"missing_us={stats['missing_us']} missing_uk={stats['missing_uk']}",
            flush=True,
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
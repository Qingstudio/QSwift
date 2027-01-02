"""Reproducible source download & local cache management.

Usage:
    python3 pipeline/sources/fetch_sources.py --all
    python3 pipeline/sources/fetch_sources.py --only ipa_us ipa_uk
    python3 pipeline/sources/fetch_sources.py --verify
"""
from __future__ import annotations

import argparse
import os
import shutil
import sys
import urllib.request
from dataclasses import dataclass
from pathlib import Path

SOURCES_DIR = Path(__file__).resolve().parent
ROOT = Path(__file__).resolve().parents[2]
CACHE_DIR = SOURCES_DIR / "cache"
LEGACY_RAW = SOURCES_DIR.parent / "raw"


@dataclass(frozen=True)
class SourceSpec:
    name: str
    filename: str
    url: str
    license: str
    description: str
    legacy_paths: tuple[Path, ...] = ()
    min_bytes: int = 1024


SOURCES: dict[str, SourceSpec] = {
    "ecdict": SourceSpec(
        name="ecdict",
        filename="ecdict.csv",
        url="https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv",
        license="MIT",
        description="ECDICT 英汉词典底表：cet4/cet6 标签、bnc/frq 词频、词形变化、中文释义",
        legacy_paths=(LEGACY_RAW / "ecdict.csv",),
        min_bytes=10_000_000,
    ),
    "ipa_us": SourceSpec(
        name="ipa_us",
        filename="en_US.txt",
        url="https://raw.githubusercontent.com/open-dict-data/ipa-dict/master/data/en_US.txt",
        license="MIT",
        description="ipa-dict 美式音标映射表（en_US）",
        min_bytes=500_000,
    ),
    "ipa_uk": SourceSpec(
        name="ipa_uk",
        filename="en_UK.txt",
        url="https://raw.githubusercontent.com/open-dict-data/ipa-dict/master/data/en_UK.txt",
        license="MIT",
        description="ipa-dict 英式音标映射表（en_UK）",
        min_bytes=500_000,
    ),
    "kaikki": SourceSpec(
        name="kaikki",
        filename="kaikki_en.jsonl.gz",
        url="https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz",
        license="CC BY-SA 4.0 (Wiktionary / Wiktextract)",
        description="kaikki.org English Wiktextract JSONL（gzip，逐行流式过滤四六级目标词）",
        min_bytes=50_000_000,
    ),
}


def cache_path(name: str) -> Path:
    """Return the canonical cached file path for a source."""
    if name not in SOURCES:
        raise KeyError(f"unknown source: {name}")
    return CACHE_DIR / SOURCES[name].filename


def resolve_path(name: str) -> Path:
    """Return an existing local path (cache first, then legacy raw copies)."""
    spec = SOURCES[name]
    cached = cache_path(name)
    if cached.is_file() and cached.stat().st_size >= spec.min_bytes:
        return cached
    for legacy in spec.legacy_paths:
        if legacy.is_file() and legacy.stat().st_size >= spec.min_bytes:
            return legacy
    raise FileNotFoundError(
        f"source '{name}' not downloaded yet; run: python3 pipeline/sources/fetch_sources.py --only {name}"
    )


def is_cached(name: str) -> bool:
    try:
        resolve_path(name)
        return True
    except FileNotFoundError:
        return False


def _download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "minimalist-vocab-pipeline/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp, tmp.open("wb") as out:
        total = int(resp.headers.get("Content-Length") or 0)
        done = 0
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            out.write(chunk)
            done += len(chunk)
            if total:
                pct = done * 100 / total
                sys.stdout.write(f"\r  {dest.name}: {done / 1e6:.1f}/{total / 1e6:.1f} MB ({pct:.1f}%)")
            else:
                sys.stdout.write(f"\r  {dest.name}: {done / 1e6:.1f} MB")
            sys.stdout.flush()
        sys.stdout.write("\n")
    os.replace(tmp, dest)


def ensure_source(name: str, *, force: bool = False) -> Path:
    """Download source into cache if missing; skip when a complete file exists."""
    if name not in SOURCES:
        raise KeyError(f"unknown source: {name}")
    spec = SOURCES[name]
    dest = cache_path(name)
    if not force and dest.is_file() and dest.stat().st_size >= spec.min_bytes:
        print(f"[skip] {name}: cached at {dest} ({dest.stat().st_size / 1e6:.1f} MB)")
        return dest
    if not force:
        for legacy in spec.legacy_paths:
            if legacy.is_file() and legacy.stat().st_size >= spec.min_bytes:
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(legacy, dest)
                print(f"[seed] {name}: copied from legacy raw {legacy}")
                return dest
    print(f"[download] {name}: {spec.url}")
    _download(spec.url, dest)
    if dest.stat().st_size < spec.min_bytes:
        raise RuntimeError(f"downloaded file too small for {name}: {dest.stat().st_size} bytes")
    print(f"[ok] {name}: {dest} ({dest.stat().st_size / 1e6:.1f} MB, {spec.license})")
    return dest


def verify_sources() -> dict[str, bool]:
    result: dict[str, bool] = {}
    for name, spec in SOURCES.items():
        path = resolve_path(name) if is_cached(name) else None
        ok = path is not None
        result[name] = ok
        detail = f"{path} ({path.stat().st_size / 1e6:.1f} MB)" if path else "MISSING"
        print(f"[{'ok' if ok else 'missing'}] {name}: {detail} — {spec.license}")
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", nargs="+", choices=sorted(SOURCES), help="only fetch these sources")
    parser.add_argument("--all", action="store_true", help="fetch every source (default)")
    parser.add_argument("--force", action="store_true", help="re-download even if cached")
    parser.add_argument("--verify", action="store_true", help="only print cache status")
    args = parser.parse_args(argv)

    if args.verify:
        status = verify_sources()
        return 0 if all(status.values()) else 1

    names = sorted(SOURCES) if args.all or not args.only else args.only
    for name in names:
        ensure_source(name, force=args.force)
    verify_sources()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Stage 3 · 真人原声拉取 + 四道自动化质检流水线（可断点续传）。

用法示例：
  # 20 个 CET-4 高频词抽检（美音 + 英音）
  python3 pipeline/audio/clean_human.py --limit 20

  # 指定词包、指定单词
  python3 pipeline/audio/clean_human.py --pack static/data/pack_cet4_core.json --accents us

产物：
  {out}/human/{us|uk}/{wordId}_{hash6}.mp3    规整后的 24kbps / 22.05kHz / mono 真人录音
  {out}/human/attribution.json                逐词署名元数据（speaker / sourceFile / license）

原始录音缓存：pipeline/.cache/raw_human/（不进 git）
断点状态：    pipeline/.cache/clean_human_state.json（已通过的词重跑自动跳过）
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import time
from pathlib import Path
from typing import Any

WORK_DIR = Path(__file__).resolve().parent
ROOT = WORK_DIR.parents[1]
if str(WORK_DIR) not in sys.path:
    sys.path.insert(0, str(WORK_DIR))

import ffmpeg_qc  # noqa: E402
import human_sources  # noqa: E402

CACHE_ROOT = ROOT / "pipeline" / ".cache"
DEFAULT_STATE = CACHE_ROOT / "clean_human_state.json"
DEFAULT_OUT = ROOT / "dist" / "releases"
DEFAULT_PACKS = [
    ROOT / "static" / "data" / "pack_cet4_core.json",
    ROOT / "static" / "data" / "pack_cet6_inc.json",
]
# 兼容旧命名：cet6_inc 尚未生成时退回 cet6_core
LEGACY_CET6_PACK = ROOT / "static" / "data" / "pack_cet6_core.json"


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def load_json(path: Path, default: Any) -> Any:
    if not path.is_file():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


def save_json_atomic(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def load_words(pack_paths: list[Path], limit: int | None, only: list[str]) -> list[tuple[str, str]]:
    """按词包顺序收集 (wordId, word)，按 wordId 去重。"""
    seen: set[str] = set()
    out: list[tuple[str, str]] = []
    only_set = set(only)
    for pack_path in pack_paths:
        data = load_json(pack_path, {})
        for item in data.get("words", []):
            wid = str(item.get("id", "")).strip()
            word = str(item.get("word", "")).strip()
            if not wid or not word or wid in seen:
                continue
            if only_set and wid not in only_set and word.lower() not in only_set:
                continue
            seen.add(wid)
            out.append((wid, word))
            if limit is not None and len(out) >= limit:
                return out
    return out


def build_attribution(state: dict[str, Any]) -> dict[str, Any]:
    entries: dict[str, dict[str, Any]] = {"us": {}, "uk": {}}
    for rec in state.get("records", {}).values():
        if rec.get("status") != "ok":
            continue
        accent = rec.get("accent")
        if accent not in entries:
            entries[accent] = {}
        meta = rec.get("sourceMeta", {}) or {}
        metrics = rec.get("metrics", {}) or {}
        entries[accent][rec["wordId"]] = {
            "file": rec["file"],
            "hash6": rec["hash6"],
            "word": rec.get("word", ""),
            "speaker": meta.get("speaker", ""),
            "sourceFile": meta.get("sourceFile", ""),
            "sourceUrl": meta.get("sourceUrl", ""),
            "license": meta.get("license", ""),
            "licenseUrl": meta.get("licenseUrl", ""),
            "bytes": rec.get("bytes", 0),
            "lufs": metrics.get("outputLufs"),
            "truePeak": metrics.get("outputTruePeak"),
            "durationMs": metrics.get("trimmedDurationMs"),
        }
    return {"schemaVersion": 1, "updatedAt": now_iso(), "entries": entries}


def process_one(
    *,
    word_id: str,
    word: str,
    accent: str,
    out_dir: Path,
    cache_dir: Path,
    search_cache: human_sources.SearchCache,
    delay: float,
    force: bool,
    dry_run: bool,
) -> dict[str, Any]:
    """处理单个 (word, accent)：检索 → 逐个候选下载 + 质检，首个通过者胜出。"""
    candidates = human_sources.search_candidates(word, accent, search_cache)
    record: dict[str, Any] = {
        "accent": accent,
        "wordId": word_id,
        "word": word,
        "status": "no_source",
        "file": "",
        "hash6": "",
        "bytes": 0,
        "metrics": {},
        "sourceMeta": {},
        "attempts": [],
        "updatedAt": now_iso(),
    }
    if dry_run:
        record["candidates"] = [
            {"sourceFile": c["sourceFile"], "source": c["source"], "speaker": c["speaker"]}
            for c in candidates
        ]
        record["status"] = "ok" if candidates else "no_source"
        return record

    for cand in candidates:
        raw = human_sources.download_candidate(cand, cache_dir)
        if raw is None:
            record["attempts"].append(
                {"sourceFile": cand["sourceFile"], "result": "rejected", "reason": "download_failed"}
            )
            continue

        # 先写临时文件再原子替换，避免中断留下半截产物
        tmp_out = out_dir / accent / f".{word_id}_pending.mp3"
        result = ffmpeg_qc.run_qc(raw, tmp_out)
        if not result.ok:
            if tmp_out.exists():
                tmp_out.unlink(missing_ok=True)
            record["attempts"].append(
                {
                    "sourceFile": cand["sourceFile"],
                    "result": "rejected",
                    "reason": result.reason,
                }
            )
            if delay > 0:
                time.sleep(delay)
            continue

        final_name = f"{word_id}_{result.hash6}.mp3"
        final_path = out_dir / accent / final_name
        final_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_out.replace(final_path)

        record.update(
            {
                "status": "ok",
                "file": final_name,
                "hash6": result.hash6,
                "bytes": final_path.stat().st_size,
                "metrics": result.metrics,
                "sourceMeta": {
                    "speaker": cand.get("speaker", ""),
                    "sourceFile": cand.get("sourceFile", ""),
                    "sourceUrl": cand.get("descriptionUrl", ""),
                    "license": cand.get("license", ""),
                    "licenseUrl": cand.get("licenseUrl") or "",
                    "source": cand.get("source", ""),
                },
            }
        )
        record["attempts"].append(
            {"sourceFile": cand["sourceFile"], "result": "ok", "reason": ""}
        )
        return record

    if any(a.get("reason") != "download_failed" for a in record["attempts"]):
        record["status"] = "rejected"
    return record


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument(
        "--pack",
        action="append",
        type=Path,
        default=None,
        help="词包 JSON 路径，可重复；默认 CET-4 核心高频 + CET-6 进阶增量",
    )
    parser.add_argument("--accents", default="us,uk", help="口音列表，逗号分隔：us,uk")
    parser.add_argument("--limit", type=int, default=None, help="仅取前 N 个词（抽检用）")
    parser.add_argument("--only", nargs="*", default=[], help="仅处理指定 wordId 或单词")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="构建产物根目录（dist/releases）")
    parser.add_argument("--cache-dir", type=Path, default=human_sources.RAW_CACHE_DIR)
    parser.add_argument("--state", type=Path, default=DEFAULT_STATE)
    parser.add_argument("--force", action="store_true", help="忽略断点状态，重新处理已通过的词")
    parser.add_argument("--refresh-search", action="store_true", help="忽略搜索缓存重新请求 Commons")
    parser.add_argument("--delay", type=float, default=0.3, help="候选之间的礼貌间隔（秒）")
    parser.add_argument("--dry-run", action="store_true", help="只检索候选，不下载/不质检")
    args = parser.parse_args(argv)

    packs = args.pack or [
        p if p.is_file() else LEGACY_CET6_PACK
        for p in DEFAULT_PACKS
        if p.is_file() or p.name == "pack_cet6_inc.json"
    ]
    accents = [a.strip() for a in args.accents.split(",") if a.strip() in ("us", "uk")]
    if not accents:
        print("no valid accents (use us,uk)", file=sys.stderr)
        return 2

    words = load_words(packs, args.limit, args.only)
    if not words:
        print("no words selected", file=sys.stderr)
        return 2

    out_root: Path = args.out
    human_root = out_root / "human"
    for accent in accents:
        (human_root / accent).mkdir(parents=True, exist_ok=True)

    state = load_json(args.state, {"schemaVersion": 1, "records": {}})
    records: dict[str, Any] = state.setdefault("records", {})
    search_cache = human_sources.SearchCache(refresh=args.refresh_search)

    jobs = [(wid, word, accent) for accent in accents for wid, word in words]
    total = len(jobs)
    stats = {"ok": 0, "skipped": 0, "rejected": 0, "no_source": 0}
    downloaded_bytes: list[int] = []
    loudness_values: list[float] = []

    print(
        f"clean_human: {len(words)} words × {len(accents)} accents = {total} jobs "
        f"→ {human_root}",
        flush=True,
    )

    for idx, (word_id, word, accent) in enumerate(jobs, 1):
        key = f"{accent}:{word_id}"
        existing = records.get(key)
        if (
            not args.force
            and not args.dry_run
            and existing
            and existing.get("status") == "ok"
            and (human_root / accent / existing.get("file", "")).is_file()
        ):
            stats["skipped"] += 1
            print(f"[{idx:03d}/{total}] {accent} {word_id} {word:16s} SKIP (cached)", flush=True)
            continue

        rec = process_one(
            word_id=word_id,
            word=word,
            accent=accent,
            out_dir=human_root,
            cache_dir=args.cache_dir,
            search_cache=search_cache,
            delay=args.delay,
            force=args.force,
            dry_run=args.dry_run,
        )
        # 处理成功但覆盖旧文件：清理旧 hash 文件，避免产物目录残留
        if rec["status"] == "ok" and existing and existing.get("file") and existing["file"] != rec["file"]:
            stale = human_root / accent / existing["file"]
            if stale.is_file():
                stale.unlink(missing_ok=True)

        if not args.dry_run:
            records[key] = rec
            state["updatedAt"] = now_iso()
            save_json_atomic(args.state, state)
            if idx % 5 == 0 or idx == total:
                save_json_atomic(human_root / "attribution.json", build_attribution(state))

        stats[rec["status"]] = stats.get(rec["status"], 0) + 1
        if rec["status"] == "ok":
            m = rec.get("metrics", {})
            downloaded_bytes.append(rec.get("bytes", 0))
            if isinstance(m.get("outputLufs"), (int, float)):
                loudness_values.append(float(m["outputLufs"]))
            print(
                f"[{idx:03d}/{total}] {accent} {word_id} {word:16s} OK "
                f"{rec['file']} {rec['bytes'] / 1024:.1f}KB "
                f"{m.get('outputLufs', 0):.1f}LUFS tp={m.get('outputTruePeak', 0):.1f} "
                f"{m.get('trimmedDurationMs', 0)}ms · {rec['sourceMeta'].get('speaker', '')} "
                f"[{rec['sourceMeta'].get('license', '')}]",
                flush=True,
            )
        elif rec["status"] == "no_source":
            print(f"[{idx:03d}/{total}] {accent} {word_id} {word:16s} NO_SOURCE", flush=True)
        elif rec["status"] == "rejected":
            reasons = ",".join(
                f"{a['sourceFile']}:{a['reason']}" for a in rec.get("attempts", [])[:2]
            )
            print(
                f"[{idx:03d}/{total}] {accent} {word_id} {word:16s} REJECTED {reasons}",
                flush=True,
            )
        else:
            cand_n = len(rec.get("candidates", []))
            print(
                f"[{idx:03d}/{total}] {accent} {word_id} {word:16s} "
                f"{'HAS_CANDIDATES' if cand_n else 'NO_SOURCE'} ({cand_n})",
                flush=True,
            )

    search_cache.flush()
    if not args.dry_run:
        state["updatedAt"] = now_iso()
        save_json_atomic(args.state, state)
        save_json_atomic(human_root / "attribution.json", build_attribution(state))

    print("\n==== clean_human summary ====")
    print(
        f"jobs={total} ok={stats['ok']} skipped={stats['skipped']} "
        f"rejected={stats['rejected']} no_source={stats['no_source']}"
    )
    if downloaded_bytes:
        avg = sum(downloaded_bytes) / len(downloaded_bytes)
        print(
            f"size: n={len(downloaded_bytes)} avg={avg / 1024:.2f}KB "
            f"min={min(downloaded_bytes) / 1024:.2f}KB max={max(downloaded_bytes) / 1024:.2f}KB "
            f"total={sum(downloaded_bytes) / 1024:.1f}KB"
        )
    if loudness_values:
        print(
            f"loudness: n={len(loudness_values)} avg={sum(loudness_values) / len(loudness_values):.2f}LUFS "
            f"min={min(loudness_values):.1f} max={max(loudness_values):.1f}"
        )
    print(f"attribution → {human_root / 'attribution.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Stage 3 · 全量双轨音频打包与离线清单生成（GitHub Releases / Cloudflare R2）。

产物全部写入 `dist/releases/`（已 gitignore，Git 仓库本体不存全量音频）：
  dist/releases/kokoro/{packId}/{accent}/{wordId}_{hash6}.mp3        全量 Kokoro 常速音频
  dist/releases/kokoro_slow/{packId}/{accent}/{wordId}_{hash6}.mp3   全量 Kokoro 原生慢速复听轨
  dist/releases/human/{accent}/{wordId}_{hash6}.mp3                  通过质检的真人录音
  dist/releases/audio_{packId}_{accent}_{track}.zip                  按 词包 × 口音 × 轨道 打包的离线包
  dist/releases/audio_manifest.json                             版本化清单（体积 / sha256 / 署名索引）

用法：
  python3 pipeline/audio/package_releases.py                 # 全量：先合成缺失 Kokoro，再打包 + 清单
  python3 pipeline/audio/package_releases.py --skip-kokoro-synth   # 只重新打包 / 重算清单
  python3 pipeline/audio/package_releases.py --limit-words 20      # 小样本联调
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path
from typing import Any

WORK_DIR = Path(__file__).resolve().parent
ROOT = WORK_DIR.parents[1]
STATIC_DATA = ROOT / "static" / "data"
DEFAULT_OUT = ROOT / "dist" / "releases"
KOKORO_SCRIPT = WORK_DIR / "synth_challenge_100.py"
VENV_PYTHON = WORK_DIR / ".venv" / "bin" / "python"


def kokoro_python() -> str:
    """Kokoro 需要 soundfile / kokoro_onnx：优先用 pipeline/audio/.venv 的解释器。"""
    if VENV_PYTHON.is_file():
        return str(VENV_PYTHON)
    return sys.executable

def discover_pack_ids() -> list[str]:
    """static/data 下所有正式词包（排除 100 词首包内置体验包）。"""
    return sorted(
        p.stem[len("pack_") :]
        for p in STATIC_DATA.glob("pack_*.json")
        if p.stem != "pack_challenge_100"
    )


# 发布口径：CET-4 考纲全量 + CET-6 进阶增量 = 四六级去重全量（约 6,000 词）+ 考研考纲全量
DEFAULT_PACKS = ["cet4_full", "cet6_inc", "kaoyan_full"]
ALL_PACKS = discover_pack_ids()
ALL_ACCENTS = ["us", "uk"]
ALL_TRACKS = ["kokoro", "kokoro_slow", "human"]
# 需要调用 Kokoro 合成的轨道 → synth 脚本 variant 参数
KOKORO_TRACK_VARIANT = {"kokoro": "normal", "kokoro_slow": "slow"}

FILENAME_RE = re.compile(r"^(.+)_([a-f0-9]{6})\.mp3$", re.IGNORECASE)
ZIP_FIXED_DATE = (2026, 1, 1, 0, 0, 0)

TRACK_LICENSE = {
    "kokoro": "Apache-2.0 (Kokoro-82M generated audio)",
    "kokoro_slow": "Apache-2.0 (Kokoro-82M generated audio · native slow 0.85x)",
    "human": "CC BY-SA 4.0 / CC BY / CC0 per recording (see humanAttribution)",
}


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def log(msg: str) -> None:
    print(f"[package] {msg}", flush=True)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_json(path: Path, default: Any) -> Any:
    if not path.is_file():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


def load_pack_words(pack_id: str, limit: int | None = None) -> list[dict[str, Any]]:
    pack = load_json(STATIC_DATA / f"pack_{pack_id}.json", {})
    words = list(pack.get("words", []))
    if limit is not None:
        words = words[:limit]
    return words


# ---------------------------------------------------------------------------
# 1. 全量 Kokoro 合成（复用现有断点续传脚本）
# ---------------------------------------------------------------------------

def kokoro_out_dir(out_root: Path, pack_id: str, accent: str, track: str = "kokoro") -> Path:
    sub = track if track in KOKORO_TRACK_VARIANT else "kokoro"
    return out_root / sub / pack_id / accent


def synth_kokoro_for_pack(
    pack_id: str,
    accents: list[str],
    out_root: Path,
    limit: int | None,
    force: bool = False,
    tracks: list[str] | None = None,
) -> None:
    pack_path = STATIC_DATA / f"pack_{pack_id}.json"
    if not pack_path.is_file():
        log(f"skip kokoro {pack_id}: pack not found {pack_path}")
        return
    words = load_pack_words(pack_id, limit)
    only_ids = [w["id"] for w in words] if limit is not None else None
    synth_tracks = tracks if tracks else ["kokoro"]
    for track in synth_tracks:
        variant = KOKORO_TRACK_VARIANT.get(track, "normal")
        for accent in accents:
            target_dir = kokoro_out_dir(out_root, pack_id, accent, track)
            target_dir.mkdir(parents=True, exist_ok=True)
            cmd = [
                kokoro_python(),
                str(KOKORO_SCRIPT),
                "--pack",
                str(pack_path),
                "--out",
                str(target_dir),
                "--accent",
                accent,
                "--variant",
                variant,
                "--no-pack-write",
            ]
            if only_ids:
                cmd += ["--only", *only_ids]
            if force:
                cmd += ["--force"]
            log(
                f"kokoro synth {pack_id}/{accent}/{track} ({len(words)} words) → {target_dir}"
            )
            started = time.time()
            rc = subprocess.run(cmd, check=False).returncode
            log(
                f"kokoro synth {pack_id}/{accent}/{track} rc={rc} "
                f"elapsed={time.time() - started:.1f}s"
            )
            if rc != 0:
                raise SystemExit(
                    f"kokoro synth failed for {pack_id}/{accent}/{track} (rc={rc})"
                )


def _synth_module():
    """延迟导入 synth_challenge_100（复用其断点状态路径 / 音色锁定义）。"""
    if str(WORK_DIR) not in sys.path:
        sys.path.insert(0, str(WORK_DIR))
    import synth_challenge_100

    return synth_challenge_100


def seed_kokoro_from_siblings(
    pack_id: str,
    words: list[dict[str, Any]],
    accents: list[str],
    out_root: Path,
    tracks: list[str],
) -> int:
    """同词跨词包复用 Kokoro 音频（考研包与四六级词包重合约 90%，只做增量合成）。

    从 out_root/{track}/{其他词包}/{accent}/ 按 wordId 复制已有 mp3 到目标词包目录，
    并把条目写入 synth 脚本的断点状态 `.build_state_*.json`，
    让随后的 Kokoro 合成自动 SKIP 这些词，只合成真正新增的词。
    返回复制的文件数。
    """
    synth = _synth_module()
    pack_path = STATIC_DATA / f"pack_{pack_id}.json"
    seeded_total = 0
    for track in tracks:
        if track not in KOKORO_TRACK_VARIANT:
            continue
        variant = KOKORO_TRACK_VARIANT[track]
        for accent in accents:
            target_dir = kokoro_out_dir(out_root, pack_id, accent, track)
            target_idx = indexed_mp3s(target_dir)
            # 同轨道同口音下其他词包的已有录音（词包名排序，先到先得，结果确定）
            siblings: dict[str, Path] = {}
            track_root = out_root / track
            if track_root.is_dir():
                for pack_dir in sorted(track_root.iterdir(), key=lambda p: p.name):
                    if not pack_dir.is_dir() or pack_dir.name == pack_id:
                        continue
                    for wid, p in indexed_mp3s(pack_dir / accent).items():
                        siblings.setdefault(wid, p)
            if not siblings:
                continue
            state_path = synth.state_path_for(pack_path, target_dir, accent, variant)
            state = synth.load_state(state_path)
            state["spec"] = synth.SPEC_TAG
            completed = state.setdefault("completed", {})
            cfg = synth.ACCENT_CONFIG[accent]
            voice = cfg["default_voice"]
            lang = cfg["lang"]
            speed = synth.SLOW_SPEED if variant == "slow" else 1.0
            seeded = 0
            target_dir.mkdir(parents=True, exist_ok=True)
            for w in words:
                wid = w["id"]
                if wid in target_idx:
                    continue
                src = siblings.get(wid)
                if src is None:
                    continue
                dest = target_dir / src.name
                if not dest.exists():
                    shutil.copy2(src, dest)
                completed[wid] = {
                    "file": src.name,
                    "voice": voice,
                    "lang": lang,
                    "speed": speed,
                }
                seeded += 1
            if seeded:
                synth.save_state(state_path, state)
                log(
                    f"seed {pack_id}/{accent}/{track}: reused {seeded} kokoro files from sibling packs"
                )
            seeded_total += seeded
    return seeded_total


# ---------------------------------------------------------------------------
# 2. 收集词条音频
# ---------------------------------------------------------------------------

def indexed_mp3s(directory: Path) -> dict[str, Path]:
    """把目录内 {wordId}_{hash6}.mp3 按 wordId 建索引。"""
    out: dict[str, Path] = {}
    if not directory.is_dir():
        return out
    for p in sorted(directory.glob("*.mp3")):
        m = FILENAME_RE.match(p.name)
        if not m:
            continue
        out[m.group(1)] = p
    return out


def collect_kokoro_files(
    words: list[dict[str, Any]], kokoro_dir: Path
) -> tuple[list[tuple[str, Path]], list[str]]:
    """返回 ([(wordId, mp3Path)], 缺失 wordIds)。"""
    idx = indexed_mp3s(kokoro_dir)
    files: list[tuple[str, Path]] = []
    missing: list[str] = []
    for w in words:
        wid = w["id"]
        hit = idx.get(wid)
        if hit:
            files.append((wid, hit))
        else:
            missing.append(wid)
    return files, missing


def load_human_attribution(human_root: Path) -> dict[str, dict[str, Any]]:
    data = load_json(human_root / "attribution.json", {})
    entries = data.get("entries", {}) if isinstance(data, dict) else {}
    return {acc: dict(entries.get(acc, {}) or {}) for acc in ALL_ACCENTS}


def sync_human_alias_files(
    human_attr: dict[str, dict[str, Any]],
    words_by_pack: dict[str, list[dict[str, Any]]],
    human_root: Path,
) -> dict[str, dict[str, Any]]:
    """同词不同 wordId 的真人录音复用。

    例如 cet6_full 与 cet4_core 有重合单词但 wordId 前缀不同：
    若 attribution 中已有同单词（不区分大小写）的真人录音，则复制/别名出
    `{packWordId}_{hash6}.mp3`，并在署名索引中补上该 wordId 的条目。
    返回补全后的署名索引（含别名条目）。
    """
    for accent in ALL_ACCENTS:
        acc_dir = human_root / accent
        entries = human_attr.setdefault(accent, {})
        word_to_entry: dict[str, dict[str, Any]] = {}
        for meta in entries.values():
            w = str(meta.get("word", "")).lower()
            if w and w not in word_to_entry:
                word_to_entry[w] = meta

        for pack_id, words in words_by_pack.items():
            for w in words:
                wid = w["id"]
                if wid in entries:
                    continue
                meta = word_to_entry.get(str(w.get("word", "")).lower())
                if not meta:
                    continue
                src = acc_dir / meta["file"]
                if not src.is_file():
                    continue
                alias_file = f"{wid}_{meta['hash6']}.mp3"
                dest = acc_dir / alias_file
                if not dest.exists():
                    shutil.copy2(src, dest)
                entries[wid] = {**meta, "file": alias_file}
    return human_attr


def collect_human_files(
    words: list[dict[str, Any]],
    human_attr_accent: dict[str, dict[str, Any]],
    human_dir: Path,
) -> list[tuple[str, Path]]:
    files: list[tuple[str, Path]] = []
    for w in words:
        wid = w["id"]
        meta = human_attr_accent.get(wid)
        if not meta:
            continue
        p = human_dir / meta["file"]
        if p.is_file():
            files.append((wid, p))
    return files


# ---------------------------------------------------------------------------
# 3. 离线包 zip（确定性条目顺序，便于复现 sha256）
# ---------------------------------------------------------------------------

def build_zip(out_zip: Path, files: list[tuple[str, Path]], compress: bool = False) -> dict[str, Any]:
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    tmp_zip = out_zip.with_suffix(".zip.tmp")
    compression = zipfile.ZIP_DEFLATED if compress else zipfile.ZIP_STORED
    written = 0
    with zipfile.ZipFile(tmp_zip, "w", compression=compression, allowZip64=True) as zf:
        for _wid, path in sorted(files, key=lambda item: item[1].name):
            info = zipfile.ZipInfo(filename=path.name, date_time=ZIP_FIXED_DATE)
            info.compress_type = compression
            info.external_attr = 0o644 << 16
            info.create_system = 3
            with path.open("rb") as f:
                zf.writestr(info, f.read())
            written += 1
    tmp_zip.replace(out_zip)
    return {
        "fileCount": written,
        "byteSize": out_zip.stat().st_size,
        "sha256": sha256_file(out_zip),
    }


# ---------------------------------------------------------------------------
# 4. 清单生成（扫描 dist/releases 全部离线包，增量可重跑）
# ---------------------------------------------------------------------------

def zip_mp3_count(path: Path) -> int:
    with zipfile.ZipFile(path, "r") as zf:
        return sum(1 for n in zf.namelist() if n.lower().endswith(".mp3"))


def build_manifest(
    out_root: Path,
    packs: list[str],
    accents: list[str],
    tracks: list[str],
    human_attr: dict[str, dict[str, Any]],
    expected_words: dict[tuple[str, str], int],
) -> dict[str, Any]:
    manifest_packs: list[dict[str, Any]] = []
    for pack_id in packs:
        for accent in accents:
            for track in tracks:
                zip_name = f"audio_{pack_id}_{accent}_{track}.zip"
                zip_path = out_root / zip_name
                if not zip_path.is_file():
                    continue
                count = zip_mp3_count(zip_path)
                expected = expected_words.get((pack_id, accent), count)
                manifest_packs.append(
                    {
                        "packId": pack_id,
                        "accent": accent,
                        "track": track,
                        "wordCount": count,
                        "fileCount": count,
                        "expectedWordCount": expected,
                        "complete": count >= expected,
                        "byteSize": zip_path.stat().st_size,
                        "sha256": sha256_file(zip_path),
                        "url": zip_name,
                        "license": TRACK_LICENSE.get(track, ""),
                    }
                )

    human_index: dict[str, dict[str, Any]] = {}
    for accent in accents:
        acc_entries = human_attr.get(accent, {})
        trimmed: dict[str, Any] = {}
        for wid, meta in sorted(acc_entries.items()):
            if not (out_root / "human" / accent / str(meta.get("file", ""))).is_file():
                continue
            trimmed[wid] = {
                "file": meta.get("file", ""),
                "hash6": meta.get("hash6", ""),
                "word": meta.get("word", ""),
                "speaker": meta.get("speaker", ""),
                "sourceFile": meta.get("sourceFile", ""),
                "sourceUrl": meta.get("sourceUrl", ""),
                "license": meta.get("license", ""),
                "licenseUrl": meta.get("licenseUrl", ""),
            }
        human_index[accent] = trimmed

    return {
        "schemaVersion": 1,
        "generatedAt": now_iso(),
        "storage": "relative to manifest base URL (GitHub Releases asset / Cloudflare R2 / any static host)",
        "tracks": tracks,
        "accents": accents,
        "packs": manifest_packs,
        "humanAttribution": human_index,
        "humanAttributionBasePath": "human/{accent}/{file}",
        "licenses": TRACK_LICENSE,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--packs", default=",".join(DEFAULT_PACKS), help="逗号分隔词包 id")
    parser.add_argument("--accents", default=",".join(ALL_ACCENTS), help="us,uk")
    parser.add_argument("--tracks", default=",".join(ALL_TRACKS), help="kokoro,kokoro_slow,human")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="构建产物根目录")
    parser.add_argument("--human-dir", type=Path, default=None, help="真人录音目录（默认 {out}/human）")
    parser.add_argument("--limit-words", type=int, default=None, help="每个词包仅取前 N 词（联调/抽检用）")
    parser.add_argument("--skip-kokoro-synth", action="store_true", help="跳过 Kokoro 合成，直接用已有文件打包")
    parser.add_argument("--skip-human", action="store_true", help="跳过真人轨道打包")
    parser.add_argument("--force-audio", action="store_true", help="Kokoro 全量重合成")
    parser.add_argument("--no-kokoro", action="store_true", help="不打包 kokoro 轨道（仅真人）")
    parser.add_argument("--deflate", action="store_true", help="zip 使用 deflate 压缩（默认 store，更快）")
    parser.add_argument("--keep-missing-zips", action="store_true", help="允许在词条缺失时仍生成 zip（默认仍生成但不完整）")
    args = parser.parse_args(argv)

    packs = [p.strip() for p in args.packs.split(",") if p.strip()]
    accents = [a.strip() for a in args.accents.split(",") if a.strip() in ALL_ACCENTS]
    tracks = [t.strip() for t in args.tracks.split(",") if t.strip() in ALL_TRACKS]
    out_root: Path = args.out
    human_root: Path = args.human_dir or (out_root / "human")
    out_root.mkdir(parents=True, exist_ok=True)

    words_by_pack: dict[str, list[dict[str, Any]]] = {
        pid: load_pack_words(pid, args.limit_words) for pid in packs
    }
    expected_words = {
        (pid, accent): len(words_by_pack[pid]) for pid in packs for accent in accents
    }

    # 1) Kokoro 全量合成（常速轨 + 原生慢速复听轨）：先跨词包复用同词录音，再只合成增量
    synth_tracks = [t for t in tracks if t in KOKORO_TRACK_VARIANT]
    if synth_tracks and not args.no_kokoro:
        for pid in packs:
            seed_kokoro_from_siblings(pid, words_by_pack[pid], accents, out_root, tracks)
    if synth_tracks and not args.no_kokoro and not args.skip_kokoro_synth:
        for pid in packs:
            synth_kokoro_for_pack(
                pid,
                accents,
                out_root,
                args.limit_words,
                force=args.force_audio,
                tracks=synth_tracks,
            )

    # 2) 真人录音别名同步（同词不同 wordId 复用）
    human_attr = load_human_attribution(human_root)
    human_attr = sync_human_alias_files(human_attr, words_by_pack, human_root)

    # 3) 分包打包
    built: list[str] = []
    for pid in packs:
        for accent in accents:
            for track in tracks:
                if track in KOKORO_TRACK_VARIANT and args.no_kokoro:
                    continue
                if track == "human" and args.skip_human:
                    continue
                if track in KOKORO_TRACK_VARIANT:
                    files, missing = collect_kokoro_files(
                        words_by_pack[pid], kokoro_out_dir(out_root, pid, accent, track)
                    )
                else:
                    files = collect_human_files(
                        words_by_pack[pid], human_attr.get(accent, {}), human_root / accent
                    )
                    missing = []
                zip_path = out_root / f"audio_{pid}_{accent}_{track}.zip"
                if not files:
                    log(f"skip {zip_path.name}: no audio files")
                    continue
                if missing and not args.keep_missing_zips:
                    log(
                        f"warn {zip_path.name}: {len(missing)}/{len(words_by_pack[pid])} words missing audio "
                        f"(first: {', '.join(missing[:5])})"
                    )
                info = build_zip(zip_path, files, compress=args.deflate)
                built.append(
                    f"{zip_path.name} · words={info['fileCount']} · "
                    f"{info['byteSize'] / 1024:.1f}KB · sha256={info['sha256'][:12]}…"
                )

    # 4) 清单（扫描 out_root 下所有已存在离线包，支持分类增量构建）
    expected_all: dict[tuple[str, str], int] = {}
    for pid in ALL_PACKS:
        try:
            total = len(load_json(STATIC_DATA / f"pack_{pid}.json", {}).get("words", []))
        except OSError:
            total = 0
        for accent in ALL_ACCENTS:
            expected_all[(pid, accent)] = total
    expected_all.update(expected_words)
    manifest = build_manifest(out_root, ALL_PACKS, ALL_ACCENTS, ALL_TRACKS, human_attr, expected_all)
    manifest_path = out_root / "audio_manifest.json"
    tmp = manifest_path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(manifest_path)

    total_bytes = sum(p["byteSize"] for p in manifest["packs"])
    log("built zips:")
    for line in built:
        log(f"  - {line}")
    log(
        f"manifest → {manifest_path}: {len(manifest['packs'])} packs, "
        f"{total_bytes / (1024 * 1024):.2f} MB total"
    )
    for p in manifest["packs"]:
        log(
            f"  {p['packId']}/{p['accent']}/{p['track']}: "
            f"words={p['wordCount']}/{p['expectedWordCount']} complete={p['complete']} "
            f"{p['byteSize'] / (1024 * 1024):.2f} MB sha256={p['sha256'][:12]}…"
        )
    human_total = sum(
        len(entries) for entries in manifest["humanAttribution"].values()
    )
    log(f"human attribution entries: {human_total}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

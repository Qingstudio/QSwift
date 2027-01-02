#!/usr/bin/env python3
"""全量英音慢化（Kokoro speed=0.85）去重续跑驱动。

背景：
  并发会话已产出 speed=1.0 的全量英音；用户 2027-01-02 确认全量改为 0.85 学习者语速，
  并先完成 cet4_core 1800 词试点（synth_challenge_100.py 直跑，断点见
  .build_state_cet4_core_uk_normal_*tic_audio_builtin_uk.json）。

本脚本：
  1. 联合 5 个分层词包（cet4_core/cet4_full/cet6_inc/cet6_full/kaoyan_full），
     按 word id（这些包 id 即规范词目）去重，每个词只合成一次到
     static/audio/builtin/uk/{id}_{h6}.mp3（规格/音色与 synth_challenge_100 一致：
     bf_emma / en-gb / 44.1kHz / 48kbps）。
  2. 复用 cet4_core 试点中 speed=0.85 且文件/hash 仍有效的条目。
  3. 独立断点 .build_state_uk_slow085_union.json，逐词落盘，可随时中断重跑。
  4. 合成结束把新文件名/hash 回写各包 audioFileUk / audioHashUk（裸文件名，
     App 经 static/audio/builtin/uk/<file> 解析）。
  5. challenge_100 为 c100_* 独立 ID 命名空间，不在本联合内，另行用 CLI --force 跑。

用法：
  pipeline/audio/.venv/bin/python pipeline/audio/synth_uk_slow_union.py
  pipeline/audio/.venv/bin/python pipeline/audio/synth_uk_slow_union.py --dry-run
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

import synth_challenge_100 as S  # noqa: E402

SPEED = 0.85
VOICE_UK = "bf_emma"
LANG_UK = "en-gb"
OUT_DIR = ROOT / "static" / "audio" / "builtin" / "uk"
STATE_PATH = S.WORK_DIR / ".build_state_uk_slow085_union.json"
PACK_IDS = ["cet4_core", "cet4_full", "cet6_inc", "cet6_full", "kaoyan_full"]


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def save_state(state: dict) -> None:
    STATE_PATH.write_text(
        json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def valid_existing(entry: object) -> str | None:
    """状态条目指向的 mp3 存在且文件名 hash 与内容一致时返回文件名。"""
    if not isinstance(entry, dict):
        return None
    filename = entry.get("file")
    if not isinstance(filename, str) or not filename.endswith(".mp3"):
        return None
    expected = filename.rsplit("_", 1)[-1].removesuffix(".mp3")
    dest = OUT_DIR / filename
    if not dest.is_file():
        return None
    if S.hash6_of_file(dest) != expected:
        return None
    return filename


def seed_from_pilot(state: dict) -> int:
    """把 cet4_core 试点（speed=0.85）的有效条目并入联合断点。"""
    completed = state.setdefault("completed", {})
    pilot_states = sorted(
        S.WORK_DIR.glob(".build_state_cet4_core_uk_normal_*tic_audio_builtin_uk.json")
    )
    seeded = 0
    for pilot_path in pilot_states:
        data = load_json(pilot_path)
        for wid, entry in (data.get("completed") or {}).items():
            if wid in completed:
                continue
            if not isinstance(entry, dict) or entry.get("speed") != SPEED:
                continue
            filename = valid_existing(entry)
            if not filename:
                continue
            h6 = filename.rsplit("_", 1)[-1].removesuffix(".mp3")
            completed[wid] = {"file": filename, "hash": h6, "speed": SPEED}
            seeded += 1
    return seeded


def collect_unique_words() -> list[dict]:
    """按包顺序收集去重词条（保留首次出现，cet4_core 高频词优先）。"""
    seen: set[str] = set()
    unique: list[dict] = []
    for pack_id in PACK_IDS:
        path = ROOT / "static" / "data" / f"pack_{pack_id}.json"
        data = load_json(path)
        for w in data.get("words", []):
            wid = str(w.get("id") or w.get("word") or "").strip()
            text = str(w.get("word") or "").strip()
            key = wid or text
            if not key or not text or key in seen:
                continue
            seen.add(key)
            unique.append({"id": key, "word": text})
    return unique


def write_back_packs(completed: dict) -> dict[str, int]:
    stats: dict[str, int] = {}
    for pack_id in PACK_IDS:
        path = ROOT / "static" / "data" / f"pack_{pack_id}.json"
        data = load_json(path)
        hit = 0
        for w in data.get("words", []):
            wid = str(w.get("id") or w.get("word") or "").strip()
            entry = completed.get(wid)
            if not entry:
                continue
            w["audioFileUk"] = entry["file"]
            w["audioHashUk"] = entry["hash"]
            hit += 1
        path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        stats[pack_id] = hit
    return stats


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="只统计与播种，不合成/回写")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    state = load_json(STATE_PATH) if STATE_PATH.is_file() else {"completed": {}}
    state.setdefault("completed", {})
    state["speed"] = SPEED
    state["voice"] = VOICE_UK

    seeded = seed_from_pilot(state)
    if seeded:
        save_state(state)

    words = collect_unique_words()
    completed: dict = state["completed"]
    reused = sum(1 for w in words if valid_existing(completed.get(w["id"])))
    print(
        f"[union] unique={len(words)} pilot_seeded={seeded} "
        f"already_valid={reused} todo={len(words) - reused}",
        flush=True,
    )

    if args.dry_run:
        return 0

    S.ensure_models()
    kokoro = S.make_kokoro()
    holder = [24000]
    added = failed = 0
    failures: list[str] = []

    for i, item in enumerate(words, 1):
        wid, text = item["id"], item["word"]
        existing = valid_existing(completed.get(wid))
        if existing:
            continue
        print(f"[{i:04d}/{len(words)}] {wid} {text:22s}", flush=True)
        try:
            audio = S.synthesize_word(kokoro, text, VOICE_UK, LANG_UK, holder, SPEED)
            import tempfile

            import soundfile as sf

            with tempfile.TemporaryDirectory(dir=S.WORK_DIR) as td:
                wav = Path(td) / "raw.wav"
                sf.write(str(wav), audio, holder[0])
                tmp_mp3 = Path(td) / "out.mp3"
                S.wav_to_mp3(wav, tmp_mp3)
                h6 = S.hash6_of_file(tmp_mp3)
                filename = f"{wid}_{h6}.mp3"
                S.shutil.copy2(tmp_mp3, OUT_DIR / filename)
            completed[wid] = {"file": filename, "hash": h6, "speed": SPEED}
            added += 1
            print(f"         -> {filename}", flush=True)
        except Exception as e:  # noqa: BLE001
            failed += 1
            failures.append(f"{wid}: {e}")
            print(f"         FAIL {e}", file=sys.stderr, flush=True)
        if i % 25 == 0:
            save_state(state)

    save_state(state)
    stats = write_back_packs(completed)
    print(f"[union] done added={added} failed={failed}", flush=True)
    print(f"[union] pack write-back: {stats}", flush=True)
    if failures:
        print(f"[union] {len(failures)} failure(s), first 10:", file=sys.stderr)
        for f in failures[:10]:
            print(f"  - {f}", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())

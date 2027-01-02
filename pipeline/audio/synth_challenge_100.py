#!/usr/bin/env python3
"""P12/P13 · KokoroTTS-82M batch synth for any pack → builtin or CDN dist.

Supports US / UK accents with isolated output dirs and metadata:
  static/audio/builtin/us/{wordId}_{hash6}.mp3
  static/audio/builtin/uk/{wordId}_{hash6}.mp3

Variants:
  --variant normal (default): 常速轨 speed=1.0，回写 audioFileUs / audioFileUk
  --variant slow            : 原生慢速复听轨 speed=0.85，输出到 {out}/{accent}/slow/，
                              回写 audioFileUsSlow / audioFileUkSlow（供双读第二遍使用）

Encoding spec (D): 44.1kHz mono / 48kbps MP3，替换旧的 22.05kHz / 24kbps 规格。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PACK = ROOT / "static" / "data" / "pack_challenge_100.json"
DEFAULT_BUILTIN_ROOT = ROOT / "static" / "audio" / "builtin"
WORK_DIR = Path(__file__).resolve().parent

TARGET_HZ = 44100
TARGET_KBPS = "48k"
# 规格标签写入断点状态：规格/编码变化后旧缓存自动失效并重合成
SPEC_TAG = f"hz{TARGET_HZ}_b{TARGET_KBPS}"
# 原生慢速轨的 Kokoro 合成倍速（写入 audioFile*Slow 字段）
SLOW_SPEED = 0.85
MODEL_DIR = WORK_DIR / ".models"
MODEL_ONNX = MODEL_DIR / "kokoro-v1.0.onnx"
VOICES_BIN = MODEL_DIR / "voices-v1.0.bin"

# Kokoro voice ids are prefixed by accent family: a* = American, b* = British.
# 统一音色锁（用户 2027-01-02 要求，勿改）：
#   美音/全部合成音 = af_heart；英音轨 = bf_emma（英音用美音声会使英音发音失效）
LOCKED_VOICE: dict[str, str] = {"us": "af_heart", "uk": "bf_emma"}

ACCENT_CONFIG: dict[str, dict[str, str]] = {
    "us": {
        "label": "American",
        "lang": "en-us",
        # 统一音色锁：af_heart 不可更改（用户 2027-01-02 明确要求，全部合成音必须用此声音）
        "default_voice": "af_heart",
        "voice_prefix": "a",
        "file_key": "audioFileUs",
        "legacy_file_key": "audioFile",
        "hash_key": "audioHashUs",
        "legacy_hash_key": "audioHash",
        "url_key": "audioUrlUs",
        "legacy_url_key": "audioUrl",
        "slow_file_key": "audioFileUsSlow",
        "slow_url_key": "audioUrlUsSlow",
    },
    "uk": {
        "label": "British",
        "lang": "en-gb",
        "default_voice": "bf_emma",
        "voice_prefix": "b",
        "file_key": "audioFileUk",
        "legacy_file_key": "",
        "hash_key": "audioHashUk",
        "legacy_hash_key": "",
        "url_key": "audioUrlUk",
        "legacy_url_key": "",
        "slow_file_key": "audioFileUkSlow",
        "slow_url_key": "audioUrlUkSlow",
    },
}


def ffmpeg_path() -> str:
    for candidate in (
        shutil.which("ffmpeg"),
        "/opt/homebrew/bin/ffmpeg",
        "/usr/local/bin/ffmpeg",
    ):
        if candidate and Path(candidate).is_file():
            return candidate
    raise RuntimeError("ffmpeg not found; install via Homebrew: brew install ffmpeg")


def hash6_of_file(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()[:6]


def wav_to_mp3(wav: Path, mp3: Path) -> None:
    ff = ffmpeg_path()
    cmd = [
        ff,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(wav),
        "-ar",
        str(TARGET_HZ),
        "-ac",
        "1",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        TARGET_KBPS,
        str(mp3),
    ]
    subprocess.run(cmd, check=True)


def ensure_models() -> None:
    if MODEL_ONNX.is_file() and VOICES_BIN.is_file():
        return
    script = WORK_DIR / "download_models.py"
    rc = subprocess.run([sys.executable, str(script)], check=False).returncode
    if rc != 0 or not MODEL_ONNX.is_file():
        raise RuntimeError("Kokoro ONNX model missing; run pipeline/audio/download_models.py")


def make_kokoro():
    from kokoro_onnx import EspeakConfig, Kokoro

    espeak_lib = "/opt/homebrew/lib/libespeak-ng.dylib"
    espeak_data = "/opt/homebrew/share/espeak-ng-data"
    espeak_cfg = None
    if Path(espeak_lib).is_file() and Path(espeak_data).is_dir():
        espeak_cfg = EspeakConfig(lib_path=espeak_lib, data_path=espeak_data)
    return Kokoro(str(MODEL_ONNX), str(VOICES_BIN), espeak_config=espeak_cfg)


def available_voices(kokoro) -> list[str]:
    getter = getattr(kokoro, "get_voices", None)
    if not callable(getter):
        return []
    try:
        return sorted(str(v) for v in getter())
    except Exception:  # pragma: no cover - defensive for model API changes
        return []


def validate_voice(accent: str, voice: str, voices: list[str]) -> str | None:
    """Return an error message when the chosen Kokoro voice cannot be used."""
    cfg = ACCENT_CONFIG[accent]
    label = cfg["label"]
    if voices and voice not in voices:
        hints = [v for v in voices if v.startswith(cfg["voice_prefix"])]
        return (
            f"{label} voice '{voice}' is not available in local Kokoro model "
            f"(available {label} voices: {', '.join(hints) or 'none'})"
        )
    if not voice.startswith(cfg["voice_prefix"]):
        return (
            f"voice '{voice}' is not a {label} English voice "
            f"(expected id starting with '{cfg['voice_prefix']}')"
        )
    return None


def synthesize_word(
    kokoro, word: str, voice: str, lang: str, sample_rate_holder: list[int], speed: float = 1.0
):
    audio, sr = kokoro.create(word, voice=voice, lang=lang, speed=speed)
    sample_rate_holder[0] = sr
    return audio


def state_path_for(pack: Path, out_dir: Path, accent: str, variant: str = "normal") -> Path:
    stem = pack.stem.replace("pack_", "")
    safe = re.sub(r"[^a-z0-9_]+", "_", stem)
    out_tag = re.sub(r"[^a-z0-9_]+", "_", out_dir.as_posix().replace("/", "_"))
    return WORK_DIR / f".build_state_{safe}_{accent}_{variant}_{out_tag[-20:]}.json"


def load_state(path: Path) -> dict:
    if path.is_file():
        data = json.loads(path.read_text(encoding="utf-8"))
        completed = data.setdefault("completed", {})
        return data
    return {"completed": {}}


def save_state(path: Path, state: dict) -> None:
    path.write_text(json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def resolve_out_dir(out_arg: Path, accent: str, variant: str = "normal") -> Path:
    """Default layout: static/audio/builtin/{us|uk}/[slow/]."""
    if out_arg == DEFAULT_BUILTIN_ROOT or out_arg.name == "builtin":
        base = DEFAULT_BUILTIN_ROOT / accent
        return base / "slow" if variant == "slow" else base
    return out_arg


def entry_filename(entry: object) -> str | None:
    if isinstance(entry, str):
        return entry
    if isinstance(entry, dict):
        fn = entry.get("file")
        return fn if isinstance(fn, str) else None
    return None


def cached_entry_valid(
    entry: object,
    *,
    accent: str,
    voice: str,
    out_dir: Path,
) -> str | None:
    """Return filename when cached artifact still exists with matching hash."""
    filename = entry_filename(entry)
    if not filename or not filename.endswith(".mp3"):
        return None
    expected_hash = filename.rsplit("_", 1)[-1].removesuffix(".mp3")
    if not re.fullmatch(r"[0-9a-f]{6}", expected_hash):
        return None
    if isinstance(entry, dict):
        if entry.get("voice") and entry.get("voice") != voice:
            return None
    else:
        # Legacy state stored only a filename and did not record the voice.
        default_voice = ACCENT_CONFIG[accent]["default_voice"]
        if voice != default_voice:
            return None
    dest = out_dir / filename
    if not dest.is_file():
        return None
    if hash6_of_file(dest) != expected_hash:
        return None
    return filename


def synth_one_accent(
    *,
    pack_path: Path,
    out_dir: Path,
    accent: str,
    voice: str | None,
    only: list[str] | None,
    force: bool,
    no_pack_write: bool,
    cdn_base: str,
    kokoro,
    sf,
    voices: list[str],
    variant: str = "normal",
    speed: float = 1.0,
) -> tuple[int, list[str], dict[str, int]]:
    cfg = ACCENT_CONFIG[accent]
    lang = cfg["lang"]
    voice = voice or cfg["default_voice"]
    locked = LOCKED_VOICE[accent]
    if voice != locked:
        err = (
            f"统一音色已锁定为 {locked}（af_heart 不可更改），"
            f"拒绝使用 voice={voice} 合成 {accent} 音频"
        )
        print(f"ERROR [{accent}]: {err}", file=sys.stderr)
        return 1, [err], {"added": 0, "skipped": 0, "failed": 1}
    err = validate_voice(accent, voice, voices)
    if err:
        print(f"ERROR [{accent}]: {err}", file=sys.stderr)
        return 1, [err], {"added": 0, "skipped": 0, "failed": 1}

    out_dir.mkdir(parents=True, exist_ok=True)
    state_path = state_path_for(pack_path, out_dir, accent, variant)

    data = json.loads(pack_path.read_text(encoding="utf-8"))
    words: list[dict] = data.get("words", [])
    if not words:
        print("pack has no words", file=sys.stderr)
        return 1, ["empty pack"], {"added": 0, "skipped": 0, "failed": 1}

    if only:
        want = set(only)
        words = [w for w in words if w.get("id") in want]
        if not words:
            print("no matching word ids", file=sys.stderr)
            return 1, ["no matches"], {"added": 0, "skipped": 0, "failed": 1}

    label = cfg["label"]
    print(
        f"Accent {accent}: Kokoro voice={voice} ({label} English, {lang}) "
        f"variant={variant} speed={speed} → {out_dir}"
    )
    wav_sr_holder = [24000]

    state = load_state(state_path)
    if state.get("spec") not in (None, SPEC_TAG):
        print(f"Spec changed {state.get('spec')} → {SPEC_TAG}; invalidating cached entries")
        state = {"completed": {}}
    state["spec"] = SPEC_TAG
    completed: dict = state.setdefault("completed", {})

    failures: list[str] = []
    added = 0
    skipped = 0
    failed = 0
    id_to_file: dict[str, str] = {}

    for i, item in enumerate(words, 1):
        wid = item["id"]
        text = str(item["word"]).strip()
        if not text:
            failures.append(f"{wid}: empty word")
            failed += 1
            continue

        if not force:
            cached = cached_entry_valid(
                completed.get(wid), accent=accent, voice=voice, out_dir=out_dir
            )
            if cached:
                id_to_file[wid] = cached
                completed[wid] = {"file": cached, "voice": voice, "lang": lang}
                skipped += 1
                print(f"[{i:03d}/{len(words)}] {wid} {text:20s} SKIP (cached)")
                continue

        print(f"[{i:03d}/{len(words)}] {wid} {text:20s}", flush=True)
        try:
            audio = synthesize_word(kokoro, text, voice, lang, wav_sr_holder, speed)
            with tempfile.TemporaryDirectory(dir=WORK_DIR) as td:
                wav = Path(td) / "raw.wav"
                sf.write(str(wav), audio, wav_sr_holder[0])
                tmp_mp3 = Path(td) / "out.mp3"
                wav_to_mp3(wav, tmp_mp3)
                h6 = hash6_of_file(tmp_mp3)
                filename = f"{wid}_{h6}.mp3"
                dest = out_dir / filename
                shutil.copy2(tmp_mp3, dest)
            completed[wid] = {"file": filename, "voice": voice, "lang": lang, "speed": speed}
            id_to_file[wid] = filename
            added += 1
            kb = dest.stat().st_size / 1024
            print(f"         → {filename} ({kb:.1f} KB)")
        except Exception as e:
            failures.append(f"{wid}: {e}")
            failed += 1
            print(f"         FAIL {e}", file=sys.stderr)

        save_state(state_path, state)

    save_state(state_path, state)

    if not no_pack_write and id_to_file:
        full = json.loads(pack_path.read_text(encoding="utf-8"))
        deck_id = full.get("meta", {}).get("id", "")
        base = cdn_base.rstrip("/")
        is_slow = variant == "slow"
        file_key = cfg["slow_file_key"] if is_slow else cfg["file_key"]
        url_key = cfg["slow_url_key"] if is_slow else cfg["url_key"]
        hash_key = None if is_slow else cfg["hash_key"]
        legacy_file_key = None if is_slow else cfg.get("legacy_file_key")
        legacy_hash_key = None if is_slow else cfg.get("legacy_hash_key")
        legacy_url_key = None if is_slow else cfg.get("legacy_url_key")
        url_prefix = f"{base}/{deck_id}/{accent}/slow" if is_slow else f"{base}/{deck_id}/{accent}"
        for w in full.get("words", []):
            fn = id_to_file.get(w["id"]) or entry_filename(completed.get(w["id"]))
            if not fn:
                continue
            w[file_key] = fn
            if legacy_file_key:
                w[legacy_file_key] = fn
            h6 = fn.rsplit("_", 1)[-1].removesuffix(".mp3")
            if hash_key and len(h6) == 6:
                w[hash_key] = h6
                if legacy_hash_key:
                    w[legacy_hash_key] = h6
            if base and deck_id:
                url = f"{url_prefix}/{fn}"
                w[url_key] = url
                if legacy_url_key:
                    w[legacy_url_key] = url
        pack_path.write_text(
            json.dumps(full, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"Updated {pack_path} ({accent} {variant} fields)")

    mp3s = list(out_dir.glob("*.mp3"))
    total_kb = sum(p.stat().st_size for p in mp3s) / 1024
    print(f"Builtin [{accent}/{variant}]: {len(mp3s)} files, {total_kb:.1f} KB total")
    print(f"Stats [{accent}/{variant}]: added={added} skipped={skipped} failed={failed}")
    if accent == "us" and variant == "normal" and total_kb > 1800:
        print(
            "WARN: US normal track >1800KB; consider lowering TARGET_KBPS in synth script.",
            file=sys.stderr,
        )

    stats = {"added": added, "skipped": skipped, "failed": failed}
    return (1 if failures else 0), failures, stats


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pack", type=Path, default=DEFAULT_PACK)
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_BUILTIN_ROOT,
        help="Output root; default writes to {out}/{accent}/",
    )
    parser.add_argument(
        "--accent",
        choices=["us", "uk", "all"],
        default="all",
        help="Pronunciation accent to synthesize (all = us then uk)",
    )
    parser.add_argument("--voice-us", default="af_heart", help="Kokoro US voice id（锁定 af_heart，不可更改）")
    parser.add_argument("--voice-uk", default="bf_emma", help="Kokoro UK voice id")
    parser.add_argument(
        "--lang",
        default="",
        help="Override Kokoro lang (en-us | en-gb); only valid with a single accent",
    )
    parser.add_argument(
        "--variant",
        choices=["normal", "slow"],
        default="normal",
        help="normal=常速轨；slow=原生慢速复听轨（默认 speed=0.85，写入 *Slow 字段）",
    )
    parser.add_argument(
        "--speed",
        type=float,
        default=None,
        help=f"Kokoro speed；缺省 normal=1.0 / slow={SLOW_SPEED}",
    )
    parser.add_argument("--only", nargs="*", help="Limit to word ids, e.g. c100_0001")
    parser.add_argument("--force", action="store_true", help="Regenerate even if cached")
    parser.add_argument("--no-pack-write", action="store_true", help="Skip JSON update (dry audio)")
    parser.add_argument(
        "--cdn-base",
        default="",
        help="If set, write audioUrl*={cdn-base}/{deckId}/{accent}/{audioFile} into pack",
    )
    args = parser.parse_args()

    accents = ["us", "uk"] if args.accent == "all" else [args.accent]
    voice_by_accent = {"us": args.voice_us, "uk": args.voice_uk}
    speed = args.speed if args.speed is not None else (SLOW_SPEED if args.variant == "slow" else 1.0)

    os.environ.setdefault("HF_HOME", str(WORK_DIR / ".hf"))
    os.environ.setdefault("TORCH_HOME", str(WORK_DIR / ".torch"))

    try:
        import soundfile as sf
    except ImportError as e:
        print(
            "Missing deps. Run: pipeline/audio/run.sh\n"
            f"  {e}",
            file=sys.stderr,
        )
        return 1

    try:
        ensure_models()
        kokoro = make_kokoro()
    except Exception as e:
        print(f"ERROR: failed to load Kokoro model: {e}", file=sys.stderr)
        return 1
    voices = available_voices(kokoro)

    exit_code = 0
    all_failures: list[str] = []
    total_stats = {"added": 0, "skipped": 0, "failed": 0}

    for accent in accents:
        if args.lang and len(accents) > 1:
            print("ERROR: --lang only supports a single --accent (us or uk)", file=sys.stderr)
            return 2
        if args.lang:
            ACCENT_CONFIG[accent]["lang"] = args.lang
        out_dir = resolve_out_dir(args.out, accent, args.variant)
        rc, fails, stats = synth_one_accent(
            pack_path=args.pack,
            out_dir=out_dir,
            accent=accent,
            voice=voice_by_accent[accent],
            only=args.only,
            force=args.force,
            no_pack_write=args.no_pack_write,
            cdn_base=args.cdn_base,
            kokoro=kokoro,
            sf=sf,
            voices=voices,
            variant=args.variant,
            speed=speed,
        )
        if rc != 0:
            exit_code = rc
        all_failures.extend(fails)
        for key in total_stats:
            total_stats[key] += stats[key]

    print(
        f"Total: added={total_stats['added']} "
        f"skipped={total_stats['skipped']} failed={total_stats['failed']}"
    )

    if all_failures:
        print(f"\n{len(all_failures)} failure(s):", file=sys.stderr)
        for f in all_failures[:20]:
            print(f"  - {f}", file=sys.stderr)
        if len(all_failures) > 20:
            print("  …", file=sys.stderr)

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())

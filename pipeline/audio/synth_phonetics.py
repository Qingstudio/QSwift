#!/usr/bin/env python3
"""Synthesize Kokoro US/UK audio for the phonetics classroom.

Covers:
  - 48 phoneme prompt sounds (PHONEME_TTS_TEXT values, deduped)
  - all example words from phonicsData + phoneme quiz examples

Outputs:
  static/audio/builtin/{us,uk}/ph_{p|w}_{slug}_{hash6}.mp3
  src/data/phoneticsAudio.ts (manifest, auto-generated)

Reuses the Kokoro wrapper / ffmpeg transcode helpers from synth_challenge_100.py
so both audio pipelines share one 48kbps / 44.1kHz / mono spec.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path

WORK_DIR = Path(__file__).resolve().parent
ROOT = WORK_DIR.parents[1]
sys.path.insert(0, str(WORK_DIR))
import synth_challenge_100 as base  # noqa: E402

BUILTIN_ROOT = ROOT / "static" / "audio" / "builtin"
MANIFEST_TS = ROOT / "src" / "data" / "phoneticsAudio.ts"
PHONICS_TS = ROOT / "src" / "data" / "phonicsData.ts"
EXAMPLES_TS = ROOT / "src" / "data" / "phonemeQuizExamples.ts"
MINIMAL_PAIRS_TS = ROOT / "src" / "data" / "phonemeMinimalPairs.ts"
UI_TS = ROOT / "src" / "utils" / "phoneticsUi.ts"

ACCENT_CFG = {
    # 美音固定 af_heart：音标课堂的既有音色（SPOT_CHECK.md 同款），
    # 曾因默认值误改为 af_nova 导致整批重合成换声，勿再改。
    "us": {"lang": "en-us", "voice": "af_heart", "prefix": "a", "label": "American"},
    "uk": {"lang": "en-gb", "voice": "bf_emma", "prefix": "b", "label": "British"},
}

# 提示词 → 精确 IPA（跳过 phonemizer，经 kokoro.create(is_phonemes=True) 直喂模型）。
# 背景：espeak 会把 ih/eh/ay/ow/oor/th/sh/ch/zh/ng/ts/dz/tr/dr 等提示词
# 读成字母名（如 th→"tee-aitch"、ih→"eye"），且英文拼写无法单独表示
# 多数元音。下表 IPA 全部取自 espeak-ng 对参考词/[[音素码]] 的音素化
# 输出（与 phonemizer 同引擎），保证符号都在模型词表内：
#   ɪ←sit  ɛ←bed  æ/a←cat  ə←[[@]]  ʊ←book  ɑː/ɒ←hot  eɪ←day
#   aʊ←now  ʊɹ/ʊə←tour  θ/ð/ʃ/ʒ/tʃ/ŋ/ts/dz/tɹ/dɹ + ʌ←[[XV]] 音节码
PROMPT_IPA: dict[str, dict[str, str]] = {
    "ih": {"us": "ˈɪ", "uk": "ˈɪ"},
    "eh": {"us": "ˈɛ", "uk": "ˈɛ"},
    "ae": {"us": "ˈæ", "uk": "ˈa"},
    "schwa": {"us": "ˈə", "uk": "ˈə"},
    "oo_short": {"us": "ˈʊ", "uk": "ˈʊ"},
    "o_short": {"us": "ˈɑː", "uk": "ˈɒ"},
    "ay": {"us": "ˈeɪ", "uk": "ˈeɪ"},
    "ow": {"us": "ˈaʊ", "uk": "ˈaʊ"},
    "oor": {"us": "ˈʊɹ", "uk": "ˈʊə"},
    "th": {"us": "θˈʌ", "uk": "θˈʌ"},
    "dh": {"us": "ðˈʌ", "uk": "ðˈʌ"},
    "sh": {"us": "ʃˈʌ", "uk": "ʃˈʌ"},
    "zh": {"us": "ʒˈʌ", "uk": "ʒˈʌ"},
    "ch": {"us": "tʃˈʌ", "uk": "tʃˈʌ"},
    "ng": {"us": "ŋˈʌ", "uk": "ŋˈʌ"},
    "ts": {"us": "tsˈʌ", "uk": "tsˈʌ"},
    "dz": {"us": "dzˈʌ", "uk": "dzˈʌ"},
    "tr": {"us": "tɹˈʌ", "uk": "tɹˈʌ"},
    "dr": {"us": "dɹˈʌ", "uk": "dɹˈʌ"},
}


def state_path(accent: str) -> Path:
    return WORK_DIR / f".build_state_phonetics_{accent}.json"


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.strip().lower()).strip("_")


def collect_prompt_texts() -> list[str]:
    text = UI_TS.read_text(encoding="utf-8")
    m = re.search(r"PHONEME_TTS_TEXT[^=]*=\s*\{(.*?)\};", text, re.S)
    if not m:
        raise RuntimeError("cannot parse PHONEME_TTS_TEXT")
    return sorted({v for _, v in re.findall(r'"([^"]+)":\s*"([^"]+)"', m.group(1))})


def collect_minimal_pair_words() -> set[str]:
    """易混对比词（含 targetWord），供 synth_phonetics 补录双口音音频。"""
    words: set[str] = set()
    text = MINIMAL_PAIRS_TS.read_text(encoding="utf-8")
    for key in ("word", "targetWord"):
        for m in re.finditer(rf'"{key}":\s*"([^"]+)"', text):
            w = m.group(1).strip().lower()
            if w:
                words.add(w)
    return words


def collect_example_words() -> list[str]:
    words: set[str] = set()
    ph = PHONICS_TS.read_text(encoding="utf-8")
    for m in re.finditer(r"example:\s*\{\s*word:\s*'([^']+)'", ph):
        words.add(m.group(1).strip().lower())
    ex = EXAMPLES_TS.read_text(encoding="utf-8")
    m = re.search(
        r"PHONEME_QUIZ_EXAMPLES: Record<string, PhonemeQuizExampleRow\[\]> = (\{.*\});",
        ex,
        re.S,
    )
    if not m:
        raise RuntimeError("cannot parse PHONEME_QUIZ_EXAMPLES")
    data = json.loads(m.group(1))
    for rows in data.values():
        for row in rows:
            w = str(row.get("word", "")).strip().lower()
            if w:
                words.add(w)
    words |= collect_minimal_pair_words()
    return sorted(words)


def collect_items() -> list[tuple[str, str, str]]:
    """Return [(key, kind, text)] where kind is 'p' (prompt) or 'w' (word)."""
    items: list[tuple[str, str, str]] = []
    for t in collect_prompt_texts():
        items.append((f"p:{t}", "p", t))
    for w in collect_example_words():
        items.append((f"w:{w}", "w", w))
    return items


def filename_for(kind: str, text: str, h6: str) -> str:
    return f"ph_{kind}_{slugify(text)}_{h6}.mp3"


def load_state(accent: str) -> dict:
    p = state_path(accent)
    if p.is_file():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"completed": {}}


def save_state(accent: str, state: dict) -> None:
    state_path(accent).write_text(
        json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def entry_valid(entry: object, *, accent: str, voice: str, out_dir: Path) -> str | None:
    if not isinstance(entry, dict):
        return None
    fn = entry.get("file")
    if not isinstance(fn, str) or not fn.endswith(".mp3"):
        return None
    if entry.get("voice") != voice or entry.get("lang") != ACCENT_CFG[accent]["lang"]:
        return None
    expected = fn.rsplit("_", 1)[-1].removesuffix(".mp3")
    if not re.fullmatch(r"[0-9a-f]{6}", expected):
        return None
    dest = out_dir / fn
    if not dest.is_file():
        return None
    if base.hash6_of_file(dest) != expected:
        return None
    return fn


def synth_accent(
    *,
    accent: str,
    voice: str,
    items: list[tuple[str, str, str]],
    force: bool,
    only: set[str] | None,
    kokoro,
    sf,
    voices: list[str],
) -> tuple[int, list[str]]:
    cfg = ACCENT_CFG[accent]
    locked = base.LOCKED_VOICE[accent]
    if voice != locked:
        err = (
            f"统一音色已锁定为 {locked}（af_heart 不可更改），"
            f"拒绝使用 voice={voice} 合成 {accent} 音频"
        )
        print(f"ERROR [{accent}]: {err}", file=sys.stderr)
        return 1, [err]
    err = base.validate_voice(accent, voice, voices)
    if err:
        print(f"ERROR [{accent}]: {err}", file=sys.stderr)
        return 1, [err]

    out_dir = BUILTIN_ROOT / accent
    out_dir.mkdir(parents=True, exist_ok=True)
    state = load_state(accent)
    state["voice"] = voice
    state["lang"] = cfg["lang"]
    completed: dict = state.setdefault("completed", {})

    failures: list[str] = []
    todo = [it for it in items if not only or it[0] in only]
    print(f"Phonetics [{accent}] voice={voice} ({cfg['lang']}) → {out_dir} · {len(todo)} items")
    sr_holder = [24000]

    for idx, (key, kind, text) in enumerate(todo, 1):
        if not force:
            cached = entry_valid(completed.get(key), accent=accent, voice=voice, out_dir=out_dir)
            if cached:
                print(f"[{idx:03d}/{len(todo)}] {key:16s} SKIP")
                continue
        print(f"[{idx:03d}/{len(todo)}] {key:16s} {text}", flush=True)
        try:
            prompt_ipa = PROMPT_IPA.get(text) if kind == "p" else None
            if prompt_ipa:
                # 精确 IPA 直喂模型，绕过 phonemizer（见 PROMPT_IPA 注释）
                audio, sr = kokoro.create(
                    prompt_ipa[accent], voice=voice, lang=cfg["lang"], is_phonemes=True
                )
                sr_holder[0] = sr
            else:
                audio = base.synthesize_word(kokoro, text, voice, cfg["lang"], sr_holder)
            with tempfile.TemporaryDirectory(dir=WORK_DIR) as td:
                wav = Path(td) / "raw.wav"
                sf.write(str(wav), audio, sr_holder[0])
                tmp_mp3 = Path(td) / "out.mp3"
                base.wav_to_mp3(wav, tmp_mp3)
                h6 = base.hash6_of_file(tmp_mp3)
                filename = filename_for(kind, text, h6)
                shutil.copy2(tmp_mp3, out_dir / filename)
            completed[key] = {"file": filename, "voice": voice, "lang": cfg["lang"]}
            print(f"         → {filename} ({(out_dir / filename).stat().st_size / 1024:.1f} KB)")
        except Exception as e:  # pragma: no cover - runtime protection
            failures.append(f"{key}: {e}")
            print(f"         FAIL {e}", file=sys.stderr)
        save_state(accent, state)

    save_state(accent, state)

    # 全量运行时裁剪状态：数据里已移除的词/提示词不再保留（清理孤儿文件）
    if not only:
        item_keys = {it[0] for it in items}
        for k in [k for k in completed if k not in item_keys]:
            completed.pop(k, None)
        save_state(accent, state)

    keep = {
        e.get("file")
        for e in completed.values()
        if isinstance(e, dict) and isinstance(e.get("file"), str)
    }
    for p in out_dir.glob("ph_*.mp3"):
        if p.name not in keep:
            p.unlink()

    total = sum(p.stat().st_size for p in out_dir.glob("ph_*.mp3"))
    print(f"Phonetics [{accent}]: {len(keep)} files, {total / 1024:.1f} KB")
    return (1 if failures else 0), failures


def write_manifest(items: list[tuple[str, str, str]]) -> None:
    us_state = load_state("us").get("completed", {})
    uk_state = load_state("uk").get("completed", {})
    manifest: dict[str, dict[str, str]] = {}
    for key, _, _ in items:
        us_fn = (us_state.get(key) or {}).get("file")
        uk_fn = (uk_state.get(key) or {}).get("file")
        if not us_fn or not uk_fn:
            raise RuntimeError(f"missing audio for {key}: us={us_fn} uk={uk_fn}")
        manifest[key] = {"us": us_fn, "uk": uk_fn}

    lines = [
        "/* Auto-generated by pipeline/audio/synth_phonetics.py — do not hand-edit */",
        "",
        "export interface PhoneticsAudioPair {",
        "  us: string;",
        "  uk: string;",
        "}",
        "",
        "export const PHONETICS_AUDIO: Record<string, PhoneticsAudioPair> = {",
    ]
    for key in sorted(manifest):
        lines.append(f"  {json.dumps(key)}: {json.dumps(manifest[key], ensure_ascii=False)},")
    lines.append("};")
    lines.append("")
    MANIFEST_TS.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote manifest {MANIFEST_TS} ({len(manifest)} entries)")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--accent", choices=["us", "uk", "all"], default="all")
    parser.add_argument("--voice-us", default=ACCENT_CFG["us"]["voice"])
    parser.add_argument("--voice-uk", default=ACCENT_CFG["uk"]["voice"])
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--only", nargs="*", help="Limit to manifest keys, e.g. w:see p:ee")
    args = parser.parse_args()

    accents = ["us", "uk"] if args.accent == "all" else [args.accent]
    voices_by_accent = {"us": args.voice_us, "uk": args.voice_uk}
    items = collect_items()
    only = set(args.only) if args.only else None

    os.environ.setdefault("HF_HOME", str(WORK_DIR / ".hf"))
    os.environ.setdefault("TORCH_HOME", str(WORK_DIR / ".torch"))

    try:
        import soundfile as sf
    except ImportError as e:
        print(f"Missing deps ({e}); run pipeline/audio/run.sh", file=sys.stderr)
        return 1

    base.ensure_models()
    kokoro = base.make_kokoro()
    voices = base.available_voices(kokoro)

    rc = 0
    fails: list[str] = []
    for accent in accents:
        code, f = synth_accent(
            accent=accent,
            voice=voices_by_accent[accent],
            items=items,
            force=args.force,
            only=only,
            kokoro=kokoro,
            sf=sf,
            voices=voices,
        )
        rc = max(rc, code)
        fails.extend(f)

    if fails:
        for f in fails[:20]:
            print(f"  - {f}", file=sys.stderr)
        return rc or 1

    if not only:
        try:
            write_manifest(items)
        except RuntimeError as e:
            print(f"ERROR: {e}", file=sys.stderr)
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

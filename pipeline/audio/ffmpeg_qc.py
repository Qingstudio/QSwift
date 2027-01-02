#!/usr/bin/env python3
"""Stage 3 · 真人录音四道自动化质检 + 归一化 + 轻量化转码。

硬性准入（任一不通过即淘汰，播放时由前端无缝回退 Kokoro）：
1. 物理指标：原始采样率 >= 16kHz；裁除静音后有效时长 0.25s~2.5s；削波（clipping）检测；
2. 首尾静音：ffmpeg silenceremove 裁除首尾静音，前后各保留 30ms 自然过渡；
3. 响度：ffmpeg loudnorm 两遍法（I=-16 LUFS / TP=-1.5 dBTP / LRA=11 LU），
   编码后复测一次，落在容差内才算通过；
4. 规格：MP3 / 24kbps / 22.05kHz / 单声道（平均约 4KB/词）。

短音节处理：EBU R128 积分响度以 400ms 块为单位，<0.4s 的短词直接测量会得到 -inf。
因此统一在测量/归一化阶段前后各补 1s 数字静音（静音会被门限剔除），
归一化后再用 silenceremove 裁回 30ms 余量，既保证响度可测，也保证点击即出声。

仅依赖 Python 标准库 + 系统 ffmpeg / ffprobe。
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import shutil
import subprocess
import tempfile
from array import array
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

TARGET_HZ = "22050"
TARGET_KBPS = "24k"
TARGET_CHANNELS = "1"

MIN_SOURCE_SAMPLE_RATE = 16000
MIN_SPEECH_SECONDS = 0.25
MAX_SPEECH_SECONDS = 2.5

LOUDNESS_I = -16.0
LOUDNESS_TP = -1.5
LOUDNESS_LRA = 11.0
LOUDNESS_I_TOLERANCE = 1.0
LOUDNESS_TP_CEILING = -0.5  # dBTP，编码后允许峰值轻微上浮
LOUDNESS_CORRECTION_PASSES = 2  # 24kbps MP3 编码会损失约 0.5~1 LU，闭环补偿
LOUDNESS_PAD_SECONDS = 1.0

# 静音裁剪参数
SILENCE_THRESHOLD = "-45dB"
SILENCE_MIN_DURATION = 0.02
EDGE_PAD_SECONDS = 0.03

# 削波判定：满幅样本占比 > 1% 或连续满幅 >= 8 个采样点（约 0.36ms @22k）
CLIP_FULL_SCALE_RATIO = 0.999
CLIP_MAX_RATIO = 0.01
CLIP_MAX_RUN = 8

# 高峰值因数词（爆破音收尾等）在 TP=-1.5 约束下靠纯增益到不了 -16 LUFS，
# 先温和压缩降低波峰因数，再交给 loudnorm 定响度。
CREST_PRE_FILTER = "acompressor=threshold=-20dB:ratio=2.5:attack=5:release=80:makeup=2"


@dataclass
class QcResult:
    ok: bool
    reason: str = ""
    metrics: dict[str, Any] = field(default_factory=dict)
    output_path: Path | None = None
    hash6: str = ""


def _find_bin(name: str) -> str:
    for candidate in (
        shutil.which(name),
        f"/opt/homebrew/bin/{name}",
        f"/usr/local/bin/{name}",
    ):
        if candidate and Path(candidate).is_file():
            return candidate
    raise RuntimeError(f"{name} not found; install via Homebrew: brew install ffmpeg")


def _run(cmd: list[str], timeout: float = 60.0) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=False)


def probe_audio(path: Path) -> dict[str, Any]:
    ffprobe = _find_bin("ffprobe")
    proc = _run(
        [
            ffprobe,
            "-v",
            "error",
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=sample_rate,channels,codec_name,duration",
            "-show_entries",
            "format=duration",
            "-of",
            "json",
            str(path),
        ],
        timeout=30,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {proc.stderr.strip()[:200]}")
    data = json.loads(proc.stdout or "{}")
    streams = data.get("streams") or []
    if not streams:
        raise RuntimeError("no audio stream")
    stream = streams[0]
    duration_raw = stream.get("duration") or data.get("format", {}).get("duration") or 0
    try:
        duration = float(duration_raw)
    except (TypeError, ValueError):
        duration = 0.0
    return {
        "sampleRate": int(stream.get("sample_rate") or 0),
        "channels": int(stream.get("channels") or 0),
        "codec": str(stream.get("codec_name") or ""),
        "duration": duration,
    }


def _last_json_object(text: str) -> dict[str, Any]:
    """从 ffmpeg loudnorm print_format=json 的 stderr 中抽出 JSON 对象。"""
    start = text.rfind("{")
    end = text.rfind("}")
    if start < 0 or end <= start:
        return {}
    try:
        return json.loads(text[start : end + 1])
    except json.JSONDecodeError:
        return {}


def _to_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def silence_trim_chain() -> str:
    """裁除首尾静音，仅保留前后各 30ms 过渡余量（尾部用 areverse 复用同一滤镜）。"""
    head = (
        f"silenceremove=start_periods=1:start_duration={SILENCE_MIN_DURATION}:"
        f"start_threshold={SILENCE_THRESHOLD}:start_silence={EDGE_PAD_SECONDS}"
    )
    return f"{head},areverse,{head},areverse"


def _pad_chain() -> str:
    delay_ms = int(LOUDNESS_PAD_SECONDS * 1000)
    return f"adelay={delay_ms}:all=1,apad=pad_dur={LOUDNESS_PAD_SECONDS}"


def trim_silence(raw: Path, trimmed_wav: Path) -> None:
    ffmpeg = _find_bin("ffmpeg")
    proc = _run(
        [
            ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(raw),
            "-af",
            silence_trim_chain(),
            "-ac",
            "1",
            "-ar",
            "24000",
            "-c:a",
            "pcm_s16le",
            str(trimmed_wav),
        ],
        timeout=60,
    )
    if proc.returncode != 0 or not trimmed_wav.is_file():
        raise RuntimeError(f"silenceremove failed: {proc.stderr.strip()[:200]}")


def make_padded_wav(src: Path, dest: Path, pre_filter: str = "") -> None:
    """生成前后补静音的中间 wav（供短音节积分响度测量与归一化使用）。"""
    ffmpeg = _find_bin("ffmpeg")
    chain = f"{pre_filter},{_pad_chain()}" if pre_filter else _pad_chain()
    proc = _run(
        [
            ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(src),
            "-af",
            chain,
            "-ac",
            "1",
            "-ar",
            "24000",
            "-c:a",
            "pcm_s16le",
            str(dest),
        ],
        timeout=60,
    )
    if proc.returncode != 0 or not dest.is_file():
        raise RuntimeError(f"pad failed: {proc.stderr.strip()[:200]}")


def measure_clipping(trimmed_wav: Path) -> dict[str, float]:
    """解码为 16-bit PCM，统计满幅采样占比与最长连续满幅长度。"""
    ffmpeg = _find_bin("ffmpeg")
    proc = subprocess.run(
        [
            ffmpeg,
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(trimmed_wav),
            "-f",
            "s16le",
            "-ac",
            "1",
            "-ar",
            "24000",
            "-",
        ],
        capture_output=True,
        timeout=30,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError("pcm decode failed")
    samples = array("h")
    samples.frombytes(proc.stdout)
    total = len(samples)
    if total == 0:
        return {"samples": 0, "clipRatio": 0.0, "maxRun": 0}
    threshold = 32767 * CLIP_FULL_SCALE_RATIO
    clipped = 0
    run = 0
    max_run = 0
    for s in samples:
        if abs(s) >= threshold:
            clipped += 1
            run += 1
            if run > max_run:
                max_run = run
        else:
            run = 0
    return {
        "samples": total,
        "clipRatio": round(clipped / total, 6),
        "maxRun": max_run,
    }


def measure_loudness(path: Path) -> dict[str, float]:
    ffmpeg = _find_bin("ffmpeg")
    proc = _run(
        [
            ffmpeg,
            "-hide_banner",
            "-nostats",
            "-i",
            str(path),
            "-af",
            f"loudnorm=I={LOUDNESS_I}:TP={LOUDNESS_TP}:LRA={LOUDNESS_LRA}:print_format=json",
            "-f",
            "null",
            "-",
        ],
        timeout=60,
    )
    parsed = _last_json_object(proc.stderr)
    return {
        "inputI": _to_float(parsed.get("input_i")),
        "inputTp": _to_float(parsed.get("input_tp")),
        "inputLra": _to_float(parsed.get("input_lra")),
        "inputThresh": _to_float(parsed.get("input_thresh")),
        "targetOffset": _to_float(parsed.get("target_offset")),
        "normalizationType": str(parsed.get("normalization_type") or ""),
    }


def normalize_to_mp3(
    padded_wav: Path,
    out_mp3: Path,
    measured: dict[str, float],
    target_i: float = LOUDNESS_I,
) -> None:
    """loudnorm 归一化 → 裁回 30ms 余量 → 24kbps / 22.05kHz / mono MP3。"""
    ffmpeg = _find_bin("ffmpeg")
    loudnorm = (
        f"loudnorm=I={target_i:.2f}:TP={LOUDNESS_TP}:LRA={LOUDNESS_LRA}:"
        f"measured_I={measured['inputI']}:measured_TP={measured['inputTp']}:"
        f"measured_LRA={measured['inputLra']}:measured_thresh={measured['inputThresh']}:"
        f"offset={measured['targetOffset']}:linear=true"
    )
    chain = f"{loudnorm},{silence_trim_chain()}"
    cmd = [
        ffmpeg,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(padded_wav),
        "-af",
        chain,
        "-ar",
        TARGET_HZ,
        "-ac",
        TARGET_CHANNELS,
        "-codec:a",
        "libmp3lame",
        "-b:a",
        TARGET_KBPS,
        str(out_mp3),
    ]
    proc = _run(cmd, timeout=60)
    if proc.returncode == 0 and out_mp3.is_file() and out_mp3.stat().st_size > 0:
        return
    # 两遍线性模式失败时退回单遍动态 loudnorm（参数不变），仍强制裁静音
    fallback_cmd = [
        ffmpeg,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(padded_wav),
        "-af",
        f"loudnorm=I={target_i:.2f}:TP={LOUDNESS_TP}:LRA={LOUDNESS_LRA},{silence_trim_chain()}",
        "-ar",
        TARGET_HZ,
        "-ac",
        TARGET_CHANNELS,
        "-codec:a",
        "libmp3lame",
        "-b:a",
        TARGET_KBPS,
        str(out_mp3),
    ]
    proc = _run(fallback_cmd, timeout=60)
    if proc.returncode != 0 or not out_mp3.is_file():
        raise RuntimeError(f"loudnorm/mp3 encode failed: {proc.stderr.strip()[:200]}")


def hash6_of_file(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()[:6]


def _verify_loudness(mp3_path: Path, tmp_dir: Path) -> dict[str, float]:
    """把最终 mp3 补静音后测量，口径与输入侧一致（短音节也能测出积分响度）。"""
    verify_wav = tmp_dir / "verify_pad.wav"
    make_padded_wav(mp3_path, verify_wav)
    return measure_loudness(verify_wav)


def run_qc(raw_path: Path, out_mp3: Path) -> QcResult:
    """对单条原始录音执行四道质检；通过则写出最终 mp3，否则返回淘汰原因。"""
    metrics: dict[str, Any] = {}
    try:
        info = probe_audio(raw_path)
    except Exception as e:  # noqa: BLE001
        return QcResult(False, f"probe_failed:{e}")
    metrics["sourceSampleRate"] = info["sampleRate"]
    metrics["sourceDurationMs"] = int(round(info["duration"] * 1000))
    metrics["sourceCodec"] = info["codec"]

    # ---- 质检 1a：原始采样率 ----
    if info["sampleRate"] < MIN_SOURCE_SAMPLE_RATE:
        return QcResult(False, f"low_sample_rate:{info['sampleRate']}", metrics)
    if info["duration"] <= 0:
        return QcResult(False, "empty_audio", metrics)

    try:
        with tempfile.TemporaryDirectory(prefix="vocab_human_qc_") as td:
            tmp_dir = Path(td)
            trimmed = tmp_dir / "trimmed.wav"
            padded = tmp_dir / "padded.wav"
            tmp_mp3 = tmp_dir / "out.mp3"

            # ---- 质检 2：首尾静音裁剪（30ms 余量） ----
            trim_silence(raw_path, trimmed)
            trimmed_sec = probe_audio(trimmed)["duration"]
            metrics["trimmedDurationMs"] = int(round(trimmed_sec * 1000))

            # ---- 质检 1b：有效时长 ----
            if trimmed_sec < MIN_SPEECH_SECONDS:
                return QcResult(False, f"too_short:{trimmed_sec:.3f}s", metrics)
            if trimmed_sec > MAX_SPEECH_SECONDS:
                return QcResult(False, f"too_long:{trimmed_sec:.3f}s", metrics)

            # ---- 质检 1c：削波失真 ----
            clip = measure_clipping(trimmed)
            metrics["clipRatio"] = clip["clipRatio"]
            metrics["clipMaxRun"] = clip["maxRun"]
            if clip["clipRatio"] > CLIP_MAX_RATIO or clip["maxRun"] >= CLIP_MAX_RUN:
                return QcResult(
                    False,
                    f"clipping:ratio={clip['clipRatio']},run={clip['maxRun']}",
                    metrics,
                )

            # ---- 质检 3：EBU R128 响度归一化（loudnorm 两遍法 + 编码后闭环复测） ----
            def encode_loop(work_wav: Path) -> dict[str, float]:
                measured = measure_loudness(work_wav)
                target_i = LOUDNESS_I
                result: dict[str, float] = {}
                for _ in range(1 + LOUDNESS_CORRECTION_PASSES):
                    normalize_to_mp3(work_wav, tmp_mp3, measured, target_i=target_i)
                    result = _verify_loudness(tmp_mp3, tmp_dir)
                    if not math.isfinite(result["inputI"]) or not math.isfinite(result["inputTp"]):
                        break
                    delta = result["inputI"] - LOUDNESS_I
                    if abs(delta) <= LOUDNESS_I_TOLERANCE:
                        break
                    # 闭环补偿：把编码/裁剪造成的响度差补回 loudnorm 目标（限制在滤镜合法区间内）
                    target_i = round(max(-30.0, min(-5.0, target_i - delta)), 2)
                return result

            make_padded_wav(trimmed, padded)
            out_measure = encode_loop(padded)
            out_i = out_measure["inputI"]
            out_tp = out_measure["inputTp"]
            used_compressor = False

            # TP 卡死导致响度不够时，温和压缩后再走 loudnorm
            if abs(out_i - LOUDNESS_I) > LOUDNESS_I_TOLERANCE and out_tp > LOUDNESS_TP_CEILING - 3.0:
                compressed_pad = tmp_dir / "padded_comp.wav"
                try:
                    make_padded_wav(trimmed, compressed_pad, pre_filter=CREST_PRE_FILTER)
                    comp_measure = encode_loop(compressed_pad)
                    if abs(comp_measure["inputI"] - LOUDNESS_I) < abs(out_i - LOUDNESS_I):
                        out_measure = comp_measure
                        out_i = out_measure["inputI"]
                        out_tp = out_measure["inputTp"]
                        used_compressor = True
                except RuntimeError:
                    pass

            out_lra = out_measure["inputLra"]
            metrics["outputLufs"] = out_i
            metrics["outputTruePeak"] = out_tp
            metrics["outputLra"] = out_lra
            metrics["crestCompensated"] = used_compressor
            if abs(out_i - LOUDNESS_I) > LOUDNESS_I_TOLERANCE:
                # TP 限制下的可接受区间：真峰值合规且响度偏差 <= 2 LU
                if out_tp <= LOUDNESS_TP_CEILING and abs(out_i - LOUDNESS_I) <= 2.0:
                    metrics["tpLimited"] = True
                else:
                    return QcResult(False, f"loudness_out_of_range:{out_i:.1f}LUFS", metrics)
            if out_tp > LOUDNESS_TP_CEILING:
                return QcResult(False, f"true_peak_exceeded:{out_tp:.1f}dBTP", metrics)

            # ---- 质检 4：统一轻量化规格输出 ----
            out_info = probe_audio(tmp_mp3)
            metrics["outputSampleRate"] = out_info["sampleRate"]
            metrics["outputChannels"] = out_info["channels"]
            metrics["outputDurationMs"] = int(round(out_info["duration"] * 1000))
            metrics["bytes"] = tmp_mp3.stat().st_size
            if out_info["sampleRate"] != int(TARGET_HZ) or out_info["channels"] != 1:
                return QcResult(False, "unexpected_output_spec", metrics)
            if out_info["duration"] < MIN_SPEECH_SECONDS or out_info["duration"] > MAX_SPEECH_SECONDS + 0.3:
                return QcResult(False, f"output_duration_out_of_range:{out_info['duration']:.2f}s", metrics)

            out_mp3.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(tmp_mp3, out_mp3)
            h6 = hash6_of_file(out_mp3)
            return QcResult(True, "", metrics, output_path=out_mp3, hash6=h6)
    except Exception as e:  # noqa: BLE001
        return QcResult(False, f"ffmpeg_error:{str(e)[:160]}", metrics)

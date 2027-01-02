"""Dual-accent IPA resolution: ipa-dict -> ECDICT phonetic -> espeak-ng fallback."""
from __future__ import annotations

import csv
import re
import shutil
import subprocess
from pathlib import Path

from sources import resolve_path

_ESPEAK = shutil.which("espeak-ng") or shutil.which("espeak")
_ESPEAK_CACHE: dict[tuple[str, str], str] = {}


def _clean_ipa(raw: str) -> str:
    s = (raw or "").strip()
    if not s:
        return ""
    # ipa-dict may list variants separated by ", " — keep the first one
    s = s.split(",")[0].strip()
    s = s.strip("/[] ").strip()
    if not s:
        return ""
    return f"/{s}/"


def _load_ipa_dict(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    with path.open(encoding="utf-8", errors="replace") as f:
        for line in f:
            line = line.rstrip("\n")
            if not line:
                continue
            parts = line.split("\t")
            if len(parts) < 2:
                continue
            w = parts[0].strip().lower()
            if not w or w in out:
                continue
            ipa = _clean_ipa(parts[1])
            if ipa:
                out[w] = ipa
    return out


def _normalize_ecdict_phonetic(raw: str) -> str:
    s = (raw or "").strip()
    if not s:
        return ""
    s = s.strip("/[] ")
    # ECDICT uses ASCII apostrophes, Cyrillic schwa and colon for length marks.
    s = s.replace("ә", "ə").replace("'", "ˈ").replace("`", "ˌ").replace(":", "ː")
    s = re.sub(r"\s+", "", s)
    if not s:
        return ""
    return f"/{s}/"


def _espeak_ipa(word: str, lang: str) -> str:
    key = (word, lang)
    if key in _ESPEAK_CACHE:
        return _ESPEAK_CACHE[key]
    if not _ESPEAK:
        _ESPEAK_CACHE[key] = ""
        return ""
    voice = "en-gb" if lang == "uk" else "en-us"
    try:
        proc = subprocess.run(
            [_ESPEAK, "-q", "--ipa=3", "-v", voice, word],
            capture_output=True,
            text=True,
            check=True,
            timeout=8,
        )
        ipa = _clean_ipa(proc.stdout.replace("\u200d", "").strip())
    except (subprocess.SubprocessError, OSError):
        ipa = ""
    _ESPEAK_CACHE[key] = ipa
    return ipa


_IPA_VOWELS = "aeiouæɑɒɔəɛɪʊʌɜɚ"
_IPA_CONS = r"[^aeiouæɑɒɔəɛɪʊʌɜɚˈˌ]"  # 辅音（含 r/l 等），不含元音与重音符


def _normalize_display_ipa(raw: str, accent: str) -> str:
    """把 ipa-dict / espeak 的记法归一化到 48 音标表的符号体系。

    - ɹ→r、ɫ→l：字母异体，图表不用
    - ɐ→ə：ipa-dict UK 用 ɐ 记弱读 schwa（about/sofa/teacher）
    - ɝ：重读音节 → ɜːr（bird /ˈbɜːrd/）；非重读 → ər（teacher）
    - ɛr（原 ɛɹ）：后接词尾/辅音为 SQUARE 双元音 → er（hair/chair）；
      后接元音才是 ɛ+r（very /ˈvɛri/），保持
    - US：重读音节里的 ə（ipa-dict US 以 ə 记 STRUT）→ ʌ（cup /ˈkʌp/）
    - UK：ɛ → e（图表 DRESS 记作 /e/）
    """
    if not raw:
        return raw
    inner = raw.strip("/")
    inner = inner.replace("ɹ", "r").replace("ɫ", "l").replace("ɐ", "ə")
    inner = re.sub(rf"([ˈˌ]{_IPA_CONS}*)ɝ", r"\1ɜːr", inner)
    inner = inner.replace("ɝ", "ər").replace("ɚ", "ər")
    inner = re.sub(rf"ɛr(?![{_IPA_VOWELS}])", "er", inner)
    if accent == "us":
        inner = re.sub(rf"([ˈˌ]{_IPA_CONS}*)ə", r"\1ʌ", inner)
    else:
        inner = inner.replace("ɛ", "e").replace("iə", "ɪə")
        inner = re.sub(r"a(?![ɪʊ])", "æ", inner)  # ipa-dict UK 混用 a/æ（pan→pˈan），双元音 aɪ/aʊ 不动
    return f"/{inner}/"


# 词典（ipa-dict）个别词条的记法与 48 音标表教学口径不一致，按教材口径覆盖：
# - poor/tour/sure：图表 /ʊə/ 的经典例词，现代 RP 词典多记 ɔː，UK 统一回 ʊə
# - law/caught：美音 cot-caught 合并方言记 ɑ，非合并词典记 ɔ，与图表 /ɔː/ 对齐
_IPA_OVERRIDES: dict[str, dict[str, str]] = {
    "poor": {"uk": "/pˈʊə/", "us": "/ˈpʊr/"},
    "tour": {"uk": "/tˈʊə/"},
    "sure": {"uk": "/ʃˈʊə/"},
    "law": {"us": "/ˈlɔ/"},
    "caught": {"us": "/ˈkɔt/"},
    "here": {"us": "/ˈhɪr/"},  # ipa-dict US 记作 /hir/，图表 /ɪə/ 的美音对应 /ɪr/
}


class IpaResolver:
    """Resolves US/UK IPA for a word using cached open dictionaries."""

    def __init__(self, ecdict_rows: dict[str, dict[str, str]] | None = None) -> None:
        self._us = _load_ipa_dict(resolve_path("ipa_us"))
        self._uk = _load_ipa_dict(resolve_path("ipa_uk"))
        self._ecdict = ecdict_rows or {}

    def set_ecdict_rows(self, rows: dict[str, dict[str, str]]) -> None:
        self._ecdict = rows

    def _ecdict_phonetic(self, word: str) -> str:
        row = self._ecdict.get(word) or {}
        return _normalize_ecdict_phonetic(row.get("phonetic") or "")

    def resolve_us(self, word: str) -> str:
        w = word.lower()
        ov = _IPA_OVERRIDES.get(w, {}).get("us")
        if ov:
            return ov
        raw = self._us.get(w) or self._ecdict_phonetic(w) or _espeak_ipa(w, "us")
        return _normalize_display_ipa(raw, "us") if raw else f"/{w}/"

    def resolve_uk(self, word: str) -> str:
        w = word.lower()
        ov = _IPA_OVERRIDES.get(w, {}).get("uk")
        if ov:
            return ov
        raw = self._uk.get(w) or self._ecdict_phonetic(w) or _espeak_ipa(w, "uk")
        if raw:
            return _normalize_display_ipa(raw, "uk")
        return self.resolve_us(w)

    def resolve(self, word: str) -> tuple[str, str]:
        return self.resolve_us(word), self.resolve_uk(word)


def load_ecdict_phonetics(words: set[str]) -> dict[str, dict[str, str]]:
    """Scan ECDICT once, keeping only phonetic/translation rows for target words."""
    out: dict[str, dict[str, str]] = {}
    with resolve_path("ecdict").open(encoding="utf-8", errors="replace") as f:
        for row in csv.DictReader(f):
            w = row["word"].strip().lower()
            if w in words and w not in out:
                out[w] = row
    return out

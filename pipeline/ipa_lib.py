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
        return self._us.get(w) or self._ecdict_phonetic(w) or _espeak_ipa(w, "us") or f"/{w}/"

    def resolve_uk(self, word: str) -> str:
        w = word.lower()
        return (
            self._uk.get(w)
            or self._ecdict_phonetic(w)
            or _espeak_ipa(w, "uk")
            or self.resolve_us(w)
        )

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

"""Spelling syllabification + CMUdict stress mapping (no external Python deps)."""
from __future__ import annotations

import re
from pathlib import Path

RAW_DIR = Path(__file__).resolve().parent / "raw"
VOWELS = set("aeiouy")

_CMU: dict[str, list[str]] | None = None


def _load_cmudict() -> dict[str, list[str]]:
    global _CMU
    if _CMU is not None:
        return _CMU
    out: dict[str, list[str]] = {}
    path = RAW_DIR / "cmudict.dict"
    if path.is_file():
        with path.open(encoding="latin-1") as f:
            for line in f:
                if line.startswith(";;;"):
                    continue
                parts = line.split()
                if len(parts) < 2:
                    continue
                key = re.sub(r"\(\d+\)$", "", parts[0]).lower()
                if key not in out:
                    out[key] = parts[1:]
    _CMU = out
    return out


def heuristic_syllables(word: str) -> list[str]:
    w = word.lower()
    if not re.match(r"^[a-z]+$", w):
        return [word]
    groups: list[tuple[int, int]] = []
    i = 0
    while i < len(w):
        if w[i] in VOWELS:
            j = i
            while j < len(w) and w[j] in VOWELS:
                j += 1
            groups.append((i, j))
            i = j
        else:
            i += 1
    if not groups:
        return [word]

    # silent final e is not its own syllable
    if len(groups) > 1 and groups[-1] == (len(w) - 1, len(w)) and w.endswith("e"):
        groups = groups[:-1]

    cuts: list[int] = []
    for idx in range(1, len(groups)):
        start = groups[idx][0]
        prev_end = groups[idx - 1][1]
        cluster = start - prev_end
        if cluster <= 0:
            cut = start
        elif cluster == 1:
            cut = start
        else:
            # keep the last consonant with the following vowel, unless digraph
            cut = start - 1
        if 0 < cut < len(w) and (not cuts or cut > cuts[-1]):
            cuts.append(cut)

    parts: list[str] = []
    prev = 0
    for c in cuts:
        parts.append(w[prev:c])
        prev = c
    parts.append(w[prev:])
    parts = [p for p in parts if p]
    # sanity: no syllable without a vowel (except rare leftovers), keep joins exact
    if len(parts) == 0 or "".join(parts) != w:
        return [word]
    if len(parts) > 5:
        merged = parts[:5]
        merged[-1] = "".join(parts[4:])
        parts = merged
    return parts


def cmu_stress_index(word: str, n_syllables: int) -> int:
    if n_syllables <= 1:
        return 0
    ph = _load_cmudict().get(word.lower())
    if not ph:
        return 0
    stress: list[int] = []
    for p in ph:
        m = re.search(r"(\d)$", p)
        if m:
            stress.append(int(m.group(1)))
    if not stress:
        return 0
    pri = stress.index(1) if 1 in stress else (stress.index(2) if 2 in stress else 0)
    if len(stress) <= 1:
        return 0
    idx = round(pri * (n_syllables - 1) / (len(stress) - 1))
    return max(0, min(n_syllables - 1, idx))


def syllabify(word: str) -> tuple[list[str], int]:
    parts = heuristic_syllables(word)
    return parts, cmu_stress_index(word, len(parts))


def calc_threshold_ms(word: str) -> int:
    length = len(re.sub(r"[^a-zA-Z]", "", word))
    raw = 3600 + max(0, length - 5) * 180
    return min(5400, raw)

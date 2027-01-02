"""Deterministic build-time distractor generation.

Rules (all enforced):
1. same primary POS as the target;
2. similar frequency band (composite BNC/COCA rank proximity);
3. mutual exclusion: no synonym / shared >=2-char Chinese gloss overlap;
4. optional 形近词 injection (Levenshtein distance <= 2) for confusable pairs.
"""
from __future__ import annotations

import hashlib
import math
import random
import re

GENERIC_FALLBACK: dict[str, list[str]] = {
    "prep.": ["prep. 关于", "prep. 除…之外", "prep. 沿着", "prep. 在…之间"],
    "conj.": ["conj. 因为", "conj. 除非", "conj. 既然", "conj. 无论"],
    "adv.": ["adv. 几乎", "adv. 仍然", "adv. 已经", "adv. 尤其"],
    "aux.": ["aux. 必须", "aux. 应当", "aux. 可能", "aux. 愿意"],
    "art.": ["art. 这个", "art. 那个", "art. 某些", "art. 该"],
    "pron.": ["pron. 他", "pron. 她", "pron. 它", "pron. 他们"],
    "int.": ["int. 哎呀", "int. 噢", "int. 嗯", "int. 嗨"],
    "abbr.": ["abbr. 例如", "abbr. 等等", "abbr. 即", "abbr. 其它", "abbr. 尤其", "abbr. 注意"],
    "num.": ["num. 一", "num. 二", "num. 三", "num. 四"],
    "n.": ["n. 概念", "n. 现象", "n. 过程", "n. 结果"],
    "v.": ["v. 增加", "v. 减少", "v. 改变", "v. 保持"],
    "adj.": ["adj. 明显的", "adj. 复杂的", "adj. 稳定的", "adj. 罕见的"],
}


def _norm_gloss(s: str) -> str:
    return re.sub(r"[\s（）()【】\[\]、,，;；]", "", s or "")


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cost = 0 if ca == cb else 1
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost))
        prev = cur
    return prev[-1]


def gloss_conflicts(target_glosses: list[str], cand_glosses: list[str]) -> bool:
    """True when candidate meaning overlaps target in >=2-char substring (synonym-ish)."""
    t_grams: set[str] = set()
    for g in target_glosses:
        n = _norm_gloss(g)
        for ch in range(len(n) - 1):
            t_grams.add(n[ch : ch + 2])
    for g in cand_glosses:
        n = _norm_gloss(g)
        if not n:
            continue
        if any(n in _norm_gloss(t) or _norm_gloss(t) in n for t in target_glosses if _norm_gloss(t)):
            return True
        for ch in range(len(n) - 1):
            if n[ch : ch + 2] in t_grams:
                return True
    return False


def _morph_related(a: str, b: str) -> bool:
    if a == b:
        return True
    if len(a) >= 4 and len(b) >= 4:
        if a.startswith(b) or b.startswith(a):
            return True
        if len(a) > 4 and len(b) > 4 and (a[:4] == b[:4] and abs(len(a) - len(b)) <= 4):
            return True
    return False


def _rank_distance(r1: int, r2: int) -> float:
    a = max(1, r1)
    b = max(1, r2)
    return abs(math.log2(a / b))


class DistractorEntry(dict):
    """Lightweight entry dict: word, pos, glosses, meaning, rank."""


def generate_distractors(entries: list[dict]) -> dict[str, list[str]]:
    """entries: [{word, pos, glosses, meaning, rank}] -> {word: [d1,d2,d3]}"""
    by_pos: dict[str, list[dict]] = {}
    for e in entries:
        by_pos.setdefault(e["pos"], []).append(e)
    for lst in by_pos.values():
        lst.sort(key=lambda x: (x["rank"], x["word"]))

    out: dict[str, list[str]] = {}
    for e in entries:
        word = e["word"]
        pos = e["pos"]
        glosses = [g for g in e["glosses"] if g] or [e["meaning"]]
        target_rank = e["rank"]
        pool = [c for c in by_pos.get(pos, []) if c["word"] != word]

        # candidate eligibility: exclusion checked lazily
        def first_gloss(c: dict) -> str:
            for g in c.get("glosses") or []:
                if len(g) >= 2:
                    return g
            return ""

        def eligible(c: dict) -> bool:
            if c["meaning"] == e["meaning"]:
                return False
            if not first_gloss(c):
                return False
            if _morph_related(word, c["word"]):
                return False
            return not gloss_conflicts(glosses, c.get("glosses") or [])

        valid = [c for c in pool if eligible(c)]
        rng = random.Random(f"dist:{word}:{pos}")

        picked: list[dict] = []

        # 1) 形近词 injection (up to 1, occasionally 2 when very close)
        near_shape = [
            c
            for c in valid
            if levenshtein(word, c["word"]) <= 2 and abs(len(word) - len(c["word"])) <= 2
        ]
        near_shape.sort(
            key=lambda c: (levenshtein(word, c["word"]), _rank_distance(target_rank, c["rank"]))
        )
        if near_shape:
            picked.append(near_shape[0])

        # 2) similar frequency band candidates (same POS), closest ranks first
        def band_pick(max_distance: float, limit: int, exclude: set[str]) -> list[dict]:
            cands = [
                c
                for c in valid
                if c["word"] not in exclude and _rank_distance(target_rank, c["rank"]) <= max_distance
            ]
            def tie(c: dict) -> int:
                digest = hashlib.md5(f"{word}:{c['word']}".encode("utf-8")).hexdigest()
                return int(digest[:8], 16)

            cands.sort(
                key=lambda c: (
                    round(_rank_distance(target_rank, c["rank"]), 3),
                    tie(c),
                )
            )
            # shuffle within the nearest slice deterministically for variety
            window = cands[: max(limit * 3, 8)]
            rng2 = random.Random(f"band:{word}:{pos}:{max_distance}")
            rng2.shuffle(window)
            return window[:limit]

        used = {c["word"] for c in picked}
        for max_dist in (1.0, 2.0, 3.5, 6.0, 99.0):
            need = 3 - len(picked)
            if need <= 0:
                break
            extra = band_pick(max_dist, need, used)
            for c in extra:
                picked.append(c)
                used.add(c["word"])
            if len(picked) >= 3:
                break

        # 3) last resort: generic same-POS fallback glosses
        fallback = list(GENERIC_FALLBACK.get(pos) or GENERIC_FALLBACK["n."])
        rng.shuffle(fallback)
        result: list[str] = []
        for c in picked:
            text = f"{c['pos']} {first_gloss(c)}"
            if text not in result:
                result.append(text)
        def fb_glosses(text: str) -> list[str]:
            m = re.match(r"^[a-z]+\.\s*(.+)$", text, re.I)
            return [m.group(1)] if m else [text]

        for fb in fallback:
            if len(result) >= 3:
                break
            if fb in result or fb == e["meaning"]:
                continue
            if gloss_conflicts(glosses, fb_glosses(fb)):
                continue
            result.append(fb)
        for fb in GENERIC_FALLBACK["n."]:
            if len(result) >= 3:
                break
            if not fb.startswith(pos + " "):
                continue
            if fb in result:
                continue
            if gloss_conflicts(glosses, fb_glosses(fb)):
                continue
            result.append(fb)
        out[word] = result[:3]
    return out

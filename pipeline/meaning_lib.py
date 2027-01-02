"""Structured meanings: full POS-grouped glosses, concise examMeaning, 熟词僻义."""
from __future__ import annotations

import json
import re
from pathlib import Path

POS_NORMALIZE = {
    "a": "adj",
    "adj": "adj",
    "adjective": "adj",
    "n": "n",
    "noun": "n",
    "v": "v",
    "vt": "v",
    "vi": "v",
    "verb": "v",
    "adv": "adv",
    "ad": "adv",
    "adverb": "adv",
    "prep": "prep",
    "preposition": "prep",
    "conj": "conj",
    "conjunction": "conj",
    "aux": "aux",
    "art": "art",
    "pron": "pron",
    "pronoun": "pron",
    "int": "int",
    "interj": "int",
    "interjection": "int",
    "pl": "n",
    "sing": "n",
    "num": "num",
    "abbr": "abbr",
}

POS_LABEL = {
    "adj": "adj.",
    "n": "n.",
    "v": "v.",
    "adv": "adv.",
    "prep": "prep.",
    "conj": "conj.",
    "pron": "pron.",
    "aux": "aux.",
    "art": "art.",
    "int": "int.",
    "num": "num.",
    "abbr": "abbr.",
}

# Prefer verb/noun senses as the exam-target sense when no explicit group order exists.
EXAM_POS_PRIORITY = ["v", "n", "adj", "adv", "prep", "conj", "pron", "num", "art", "int", "aux"]

DOMAIN_PREFIX_RE = re.compile(r"^\[[^\]]{1,8}\]\s*")
POS_LINE_RE = re.compile(r"^([a-zA-Z]{1,8}\.?(?:\s*[&/]\s*[a-zA-Z]{1,8}\.?)*)\s+(.+)$")
_MIXED_LATIN_CJK = re.compile(r"[一-龥].*[a-zA-Z]{2}|[a-zA-Z]{2}.*[一-龥]")


def _pos_label(pos: str) -> str:
    return POS_LABEL.get(pos, f"{pos}.")


def clean_gloss(text: str) -> str:
    t = (text or "").strip()
    t = DOMAIN_PREFIX_RE.sub("", t)
    t = re.sub(r"（[^）]*）", "", t)
    t = re.sub(r"\([^)]*\)", "", t)
    t = re.sub(r"\.{2,}|…+", "", t)
    t = re.sub(r"\s+", " ", t).strip(" ;；,，。.、:：")
    return t


def gloss_is_usable(g: str) -> bool:
    """Drop KB/ECDICT junk and placeholder tokens."""
    if not g or "释义待补" in g:
        return False
    if _MIXED_LATIN_CJK.search(g):
        return False
    if re.search(r"^[a-z&/]{2,}$", g, re.I):
        return False
    return True


def split_glosses(raw: str, *, max_len: int = 12, limit: int = 10) -> list[str]:
    out: list[str] = []
    for part in re.split(r"[,，;；、/]", raw):
        g = clean_gloss(part)
        if not g or not gloss_is_usable(g):
            continue
        # 不配对括号 = 补注（如 "(to，after)"）被逗号切散的残渣，直接丢弃
        if g.count("(") != g.count(")") or g.count("（") != g.count("）"):
            continue
        if len(g) < 2 and not re.search(r"[一-龥]", g):
            continue
        if len(g) > max_len:
            # keep short core when the explanation is long, drop pure sentences
            if len(g) > 20:
                continue
            g = g[:max_len]
        if g not in out:
            out.append(g)
        if len(out) >= limit:
            break
    return out


def _parse_ecdict_translation(translation: str) -> list[dict]:
    groups: list[dict] = []
    by_pos: dict[str, dict] = {}
    text = (translation or "").replace("\\n", "\n")
    for line in text.split("\n"):
        line = line.strip()
        if not line:
            continue
        if line.startswith("["):
            line = DOMAIN_PREFIX_RE.sub("", line).strip()
            if not line:
                continue
            pos = "n"
            rest = line
        else:
            m = POS_LINE_RE.match(line)
            if not m:
                continue
            raw_pos = m.group(1).rstrip(".")
            first = re.split(r"[&/]", raw_pos)[0].strip().lower()
            pos = POS_NORMALIZE.get(first, first if first in POS_LABEL else "")
            if not pos:
                continue
            rest = m.group(2)
        glosses = split_glosses(rest)
        if not glosses:
            continue
        if pos not in by_pos:
            grp = {"pos": _pos_label(pos), "glosses": []}
            by_pos[pos] = grp
            groups.append(grp)
        for g in glosses:
            if g not in by_pos[pos]["glosses"] and len(by_pos[pos]["glosses"]) < 8:
                by_pos[pos]["glosses"].append(g)
    return groups


def _parse_kylebing_translations(translations: list[dict]) -> list[dict]:
    groups: list[dict] = []
    by_pos: dict[str, dict] = {}
    for item in translations:
        if not isinstance(item, dict):
            continue
        raw_type = str(item.get("type") or "n").strip().lower()
        first = re.split(r"[&/,;\s]+", raw_type)[0].strip(".")
        pos = POS_NORMALIZE.get(first, first if first in POS_LABEL else "n")
        glosses = split_glosses(str(item.get("translation") or ""), limit=8)
        if not glosses:
            continue
        if pos not in by_pos:
            grp = {"pos": _pos_label(pos), "glosses": []}
            by_pos[pos] = grp
            groups.append(grp)
        for g in glosses:
            if g not in by_pos[pos]["glosses"] and len(by_pos[pos]["glosses"]) < 8:
                by_pos[pos]["glosses"].append(g)
    return groups


def load_kylebing_groups(paths: list[Path]) -> dict[str, list[dict]]:
    """Aggregate all KyleBing translation lines per word into POS-grouped glosses."""
    raw: dict[str, list[dict]] = {}
    alpha = re.compile(r"^[a-z]+$")
    for path in paths:
        if not path.is_file():
            continue
        with path.open(encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except json.JSONDecodeError:
                    continue
                w = str(obj.get("word") or "").strip().lower()
                if not alpha.match(w):
                    continue
                ts = obj.get("translations") or []
                if isinstance(ts, list):
                    raw.setdefault(w, []).extend(ts)
    return {w: _parse_kylebing_translations(ts) for w, ts in raw.items()}


def merge_full_meanings(ecdict_groups: list[dict], kylebing_groups: list[dict]) -> list[dict]:
    """Merge POS groups: KyleBing glosses first (exam-oriented), then ECDICT extras."""
    merged: list[dict] = []
    by_pos: dict[str, dict] = {}

    def add(groups: list[dict], cap: int) -> None:
        for grp in groups:
            pos = grp["pos"]
            if pos not in by_pos:
                item = {"pos": pos, "glosses": []}
                by_pos[pos] = item
                merged.append(item)
            target = by_pos[pos]["glosses"]
            for g in grp["glosses"]:
                if not gloss_is_usable(g):
                    continue
                if g not in target and len(target) < cap:
                    target.append(g)

    add(kylebing_groups, 6)
    add(ecdict_groups, 8)
    return [g for g in merged if g["glosses"]]


def load_meaning_overrides(path: Path) -> dict[str, dict]:
    """Curated fullMeanings / examMeaning for lemmas ECDICT+KB parse poorly."""
    if not path.is_file():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    out: dict[str, dict] = {}
    for key, val in data.items():
        if isinstance(val, dict):
            out[str(key).strip().lower()] = val
    return out


def apply_meaning_override(full: list[dict], override: dict | None) -> list[dict]:
    if not override:
        return full
    if override.get("fullMeanings"):
        return list(override["fullMeanings"])
    return full


def load_rare_senses(path: Path) -> dict[str, dict]:
    if not path.is_file():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    return {k.strip().lower(): v for k, v in data.items() if isinstance(v, dict)}


def build_exam_meaning(full: list[dict], rare: dict | None) -> dict:
    """Pick 1-2 core exam senses; explicit 熟词僻义 override when curated."""
    if not full:
        raise ValueError("empty full meanings")

    if rare:
        pos = str(rare.get("pos") or "v.").strip()
        if not pos.endswith("."):
            pos += "."
        senses = [clean_gloss(s) for s in (rare.get("rare") or []) if clean_gloss(s)]
        senses = senses[:3]
        if senses:
            text = f"{pos} {'；'.join(senses)}"
            return {
                "pos": pos,
                "glosses": senses,
                "text": text,
                "rareSense": text,
                "isRareSense": True,
                "commonMeaning": str(rare.get("common") or "").strip() or None,
            }

    # 词典/大纲的首个词性组即最常见义项，优先采用；过长的解释跳过
    primary = full[0]
    chosen_pos = primary["pos"]
    glosses = primary["glosses"]
    picks: list[str] = []
    for g in glosses:
        if not gloss_is_usable(g):
            continue
        if len(g) > 10:
            continue
        if g not in picks:
            picks.append(g)
        if len(picks) == 2:
            break
    if not picks:
        picks = [g for g in glosses if gloss_is_usable(g)][:2] or glosses[:1]
    return {
        "pos": chosen_pos,
        "glosses": picks,
        "text": f"{chosen_pos} {'；'.join(picks)}",
    }

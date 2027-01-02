"""Shared deck pack builders (ECDICT + CMUdict + enrichments). P03/P13."""
from __future__ import annotations

import csv
import json
import random
import re
import shutil
import subprocess
from pathlib import Path

try:
    import eng_to_ipa as eng2ipa
except ImportError:  # pragma: no cover - optional dependency
    eng2ipa = None  # type: ignore[assignment]

try:
    import pyphen
except ImportError:  # pragma: no cover - optional dependency
    pyphen = None  # type: ignore[assignment]

ROOT = Path(__file__).resolve().parents[1]
RAW = Path(__file__).resolve().parent / "raw"
HYPH = pyphen.Pyphen(lang="en_US") if pyphen is not None else None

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
    "num": "n",
}

POS_LABEL = {
    "adj": "adj.",
    "n": "n.",
    "v": "v.",
    "adv": "adv.",
    "prep": "prep.",
    "conj": "conj.",
    "aux": "aux.",
}

FALLBACK_DISTRACTORS: dict[str, list[str]] = {
    "prep.": ["prep. 关于", "prep. 除…之外", "prep. 沿着", "prep. 在…之间"],
    "conj.": ["conj. 因为", "conj. 除非", "conj. 既然", "conj. 无论"],
    "adv.": ["adv. 几乎", "adv. 仍然", "adv. 已经", "adv. 尤其"],
    "aux.": ["aux. 必须", "aux. 应当", "aux. 可能", "aux. 愿意"],
    "art.": ["art. 一个", "art. 这个", "art. 那个", "art. 某些"],
    "pron.": ["pron. 他", "pron. 她", "pron. 它", "pron. 他们"],
    "int.": ["int. 哎呀", "int. 噢", "int. 嗯", "int. 嗨"],
    "interj.": ["interj. 哎呀", "interj. 天哪", "interj. 噢", "interj. 嗨"],
}

# Preferred POS ordering when a word has multiple entries (avoid picking rare noun for common modal/verb)
POS_PRIORITY = {
    "v": 0,
    "adj": 1,
    "n": 2,
    "adv": 3,
    "prep": 4,
    "conj": 5,
    "pron": 6,
    "aux": 7,
    "num": 8,
    "art": 9,
    "int": 10,
}

_cmu: dict[str, list[str]] | None = None


def load_cmudict() -> dict[str, list[str]]:
    global _cmu
    if _cmu is not None:
        return _cmu
    out: dict[str, list[str]] = {}
    path = RAW / "cmudict.dict"
    with path.open(encoding="latin-1") as f:
        for line in f:
            if line.startswith(";;;"):
                continue
            parts = line.split()
            key = re.sub(r"\(\d+\)$", "", parts[0]).lower()
            if key not in out:
                out[key] = parts[1:]
    _cmu = out
    return out


def ulen(s: str) -> int:
    return len(s)


def calc_threshold_ms(word: str) -> int:
    length = len(re.sub(r"[^a-zA-Z]", "", word))
    raw = 3600 + max(0, length - 5) * 180
    return min(5400, raw)


def spelling_syllables(word: str) -> list[str]:
    if HYPH is None:
        return [word.lower()]
    return [p for p in HYPH.inserted(word.lower()).split("-") if p]


def cmu_stress(word: str) -> tuple[int, int]:
    ph = load_cmudict().get(word.lower())
    if not ph:
        return 0, 1
    syllables: list[list[str]] = []
    cur: list[str] = []
    primary = 0
    for p in ph:
        cur.append(p)
        if re.search(r"\d", p):
            syllables.append(cur)
            if "1" in p:
                primary = len(syllables) - 1
            elif "2" in p and primary == 0 and "1" not in "".join(syllables[-1]):
                primary = len(syllables) - 1
            cur = []
    if cur:
        syllables.append(cur)
    n = max(1, len(syllables))
    return primary, n


def map_stress_index(word: str, syls: list[str]) -> int:
    pri, cmu_n = cmu_stress(word)
    n = len(syls)
    if n <= 1:
        return 0
    if cmu_n <= 1:
        return 0
    idx = round(pri * (n - 1) / (cmu_n - 1))
    return max(0, min(n - 1, idx))


_IPA_DICT_CACHE: dict[str, dict[str, str]] | None = None


def _load_ipa_dict() -> dict[str, dict[str, str]]:
    """Optional local ipa-dict files: pipeline/raw/ipa-dict/{en_US,en_UK}.txt."""
    global _IPA_DICT_CACHE
    if _IPA_DICT_CACHE is not None:
        return _IPA_DICT_CACHE
    out: dict[str, dict[str, str]] = {"us": {}, "uk": {}}
    base = RAW / "ipa-dict"
    candidates = {
        "us": [base / "en_US.txt", base / "en_US", base / "en_US" / "en_US.txt"],
        "uk": [
            base / "en_UK.txt",
            base / "en_UK",
            base / "en_UK" / "en_UK.txt",
            base / "en_GB.txt",
        ],
    }
    for accent, paths in candidates.items():
        for path in paths:
            if not path.is_file():
                continue
            with path.open(encoding="utf-8") as f:
                for line in f:
                    raw = line.rstrip("\n")
                    if not raw or "\t" not in raw:
                        continue
                    head, _, tail = raw.partition("\t")
                    key = head.strip().lower()
                    # ipa-dict may store multiple comma-separated variants.
                    val = tail.split(",", 1)[0].strip()
                    if key and val and key not in out[accent]:
                        out[accent][key] = val
            break
    _IPA_DICT_CACHE = out
    return out


def _ipa_dict_lookup(accent: str, word: str) -> str | None:
    return _load_ipa_dict().get(accent, {}).get(word.lower())


def espeak_ipa(word: str, voice: str) -> str:
    if not _ESPEAK:
        return ""
    try:
        proc = subprocess.run(
            [_ESPEAK, "-q", "--ipa=3", "-v", voice, word],
            capture_output=True,
            text=True,
            check=True,
            timeout=8,
        )
        return proc.stdout.strip().replace("\u200d", "")
    except (subprocess.SubprocessError, OSError):
        return ""


def to_us_ipa(word: str) -> str:
    raw = _ipa_dict_lookup("us", word)
    if not raw and eng2ipa is not None:
        raw = eng2ipa.convert(word)
        if raw and "*" in raw:
            raw = ""
    if not raw:
        raw = espeak_ipa(word, "en-us") or word
    return normalize_ipa_slash(raw)


def to_uk_ipa(word: str) -> str:
    raw = _ipa_dict_lookup("uk", word) or espeak_ipa(word, "en-gb")
    if not raw:
        return to_us_ipa(word)
    return normalize_ipa_slash(raw)


_ESPEAK = shutil.which("espeak-ng") or shutil.which("espeak")


def normalize_ipa_slash(ipa: str) -> str:
    s = (ipa or "").strip()
    if not s:
        return s
    if not s.startswith("/"):
        s = f"/{s}"
    if not s.endswith("/"):
        s = f"{s}/"
    return s


def clean_gloss_chunk(text: str) -> str:
    text = text.replace("\\n", "\n").split("\n")[0]
    text = re.sub(r"\[.*?\]", "", text)
    text = text.strip()
    return text


def _pos_label(pos: str) -> str:
    return POS_LABEL.get(pos, f"{pos}.")


def parse_meaning(translation: str) -> str | None:
    translation = (translation or "").replace("\\n", "\n")
    first = translation.split("\n")[0].strip()
    if not first:
        return None

    m = re.match(r"^([a-z]+(?:\.[a-z]+)*\.?)\s*(.+)$", first, re.I)
    if m:
        pos_raw = m.group(1).rstrip(".")
        if "." in pos_raw:
            bits = [b for b in pos_raw.lower().split(".") if b]
            pos_raw = bits[0] if bits else pos_raw
        pos = POS_NORMALIZE.get(pos_raw.lower(), pos_raw.lower())
        rest = clean_gloss_chunk(m.group(2))
    elif first.startswith("[") and "]" in first:
        bracket, _, tail = first.partition("]")
        rest = clean_gloss_chunk(tail)
        pos = "n"
    else:
        return None

    parts = re.split(r"[,，;；]", rest)
    cores: list[str] = []
    for p in parts:
        p = clean_gloss_chunk(p)
        if not p:
            continue
        if ulen(p) > 10:
            p = p[:10]
        cores.append(p)
        if len(cores) >= 2:
            break
    if not cores:
        return None
    joined = "；".join(cores[:2])
    return f"{_pos_label(pos)} {joined}"


def meaning_pos_prefix(meaning: str) -> str:
    return meaning.split(".", 1)[0].strip() + "."


def gloss_text(meaning: str) -> str:
    return meaning.split(". ", 1)[-1].strip()


def extract_ecdict_lemmas(tag: str) -> list[str]:
    rows: list[tuple[int, str]] = []
    with (RAW / "ecdict.csv").open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            tags = (row.get("tag") or "").split()
            if tag not in tags:
                continue
            w = row["word"].strip().lower()
            if not w or " " in w or "-" in w or not re.match(r"^[a-z]+$", w):
                continue
            try:
                bnc = int(row["bnc"] or 0)
            except ValueError:
                bnc = 999_999
            rows.append((bnc if bnc > 0 else 999_999, w))
    rows.sort()
    seen: set[str] = set()
    out: list[str] = []
    for _, w in rows:
        if w in seen:
            continue
        seen.add(w)
        out.append(w)
    return out


def load_ecdict_rows(words: list[str]) -> dict[str, dict[str, str]]:
    want = set(words)
    out: dict[str, dict[str, str]] = {}
    with (RAW / "ecdict.csv").open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            w = row["word"].strip().lower()
            if w in want and w not in out:
                out[w] = row
    return out


def load_enrichments(path: Path) -> dict[str, dict]:
    if not path.is_file():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def load_enrichment_batches(batches_dir: Path) -> dict[str, dict]:
    """Load non-empty word overrides from 100-word enrichment batch JSON files."""
    if not batches_dir.is_dir():
        return {}
    merged: dict[str, dict] = {}
    for p in sorted(batches_dir.glob("*.json")):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        words_map = data.get("words") if isinstance(data, dict) else None
        if not isinstance(words_map, dict):
            continue
        for w, ov in words_map.items():
            if isinstance(ov, dict) and ov:
                merged[w.strip().lower()] = ov
    return merged


def normalize_kylebing_pos(raw_type: str) -> str:
    t = (raw_type or "").strip().lower()
    if not t:
        return "n"
    # e.g. "n & v", "vt&vi", "v / n", "adj&adv"
    first = re.split(r"[&/,;\s]+", t)[0].strip(".")
    return POS_NORMALIZE.get(first, first if re.match(r"^[a-z]+$", first) else "n")


def clean_kylebing_gloss(text: str) -> str:
    t = (text or "").strip()
    # Strip full/half-width parenthetical explanations so gloss stays crisp
    t = re.sub(r"（[^）]*）", "", t)
    t = re.sub(r"\([^)]*\)", "", t)
    t = re.sub(r"\[[^\]]*\]", "", t)
    t = re.sub(r"【[^】]*】", "", t)
    t = re.sub(r"\.{2,}|…+", "", t)
    t = re.sub(r"\s+", " ", t).strip(" ;；,，。.、")
    return t


def parse_kylebing_meaning(translations: list[dict], fallback_pos: str = "n") -> str | None:
    if not translations:
        return None
    grouped: dict[str, list[str]] = {}
    pos_order: list[str] = []
    for item in translations:
        pos = normalize_kylebing_pos(str(item.get("type") or fallback_pos))
        if pos not in grouped:
            grouped[pos] = []
            pos_order.append(pos)
        raw = str(item.get("translation") or "")
        for part in re.split(r"[,，;；、]", raw):
            c = clean_kylebing_gloss(part)
            if not c:
                continue
            if ulen(c) > 10:
                continue
            if c not in grouped[pos]:
                grouped[pos].append(c)

    # Fallback: if every part was >10 chars, take first cleaned part trimmed cleanly
    if not any(grouped.values()):
        for item in translations:
            pos = normalize_kylebing_pos(str(item.get("type") or fallback_pos))
            raw = str(item.get("translation") or "")
            for part in re.split(r"[,，;；、]", raw):
                c = clean_kylebing_gloss(part)
                if c:
                    grouped.setdefault(pos, []).append(c[:10])
                    if pos not in pos_order:
                        pos_order.append(pos)
                    break
            if any(grouped.values()):
                break

    for pos in pos_order:
        cores = grouped.get(pos) or []
        if cores:
            return f"{_pos_label(pos)} {'；'.join(cores[:2])}"
    return None


def load_kylebing_jsonl(path: Path) -> tuple[list[str], dict[str, str]]:
    """Return (unique alpha lowercase words preserving order, word -> formatted meaning)."""
    if not path.is_file():
        raise SystemExit(f"missing KyleBing dataset: {path}")
    trans_by_word: dict[str, list[dict]] = {}
    order: list[str] = []
    with path.open(encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            obj = json.loads(line)
            w = str(obj.get("word") or "").strip().lower()
            if not w or not re.match(r"^[a-z]+$", w):
                continue
            if w not in trans_by_word:
                trans_by_word[w] = []
                order.append(w)
            ts = obj.get("translations") or []
            if isinstance(ts, list):
                trans_by_word[w].extend(ts)

    meanings: dict[str, str] = {}
    for w in order:
        m = parse_kylebing_meaning(trans_by_word[w])
        if m:
            meanings[w] = m
    return order, meanings


def sort_words_by_bnc(words: list[str], ecdict_bnc: dict[str, int]) -> list[str]:
    """Sort syllabus words by ECDICT BNC frequency ascending; unknown ranks go last preserving order."""
    return [
        w
        for _, w in sorted(
            enumerate(words),
            key=lambda item: (ecdict_bnc.get(item[1], 999_999), item[0]),
        )
    ]


def load_ecdict_bnc_map(words: set[str]) -> dict[str, int]:
    out: dict[str, int] = {}
    with (RAW / "ecdict.csv").open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            w = row["word"].strip().lower()
            if w in words and w not in out:
                try:
                    bnc = int(row["bnc"] or 0)
                except ValueError:
                    bnc = 0
                if bnc > 0:
                    out[w] = bnc
    return out


def _is_clean_distractor(m: str) -> bool:
    if any(bad in m for bad in ("...", "…", "(", ")", "（", "）")):
        return False
    return True


# Curated Chinese gloss synonym groups: two quiz options whose glosses fall
# into the same group read as paraphrases (e.g. 种类 vs 类型) and must not
# co-occur in one question, even when no character overlaps.
SYNONYM_GROUPS: tuple[frozenset[str], ...] = (
    frozenset({"大概", "或许", "也许", "可能", "很可能"}),
    frozenset({"种类", "类型", "类别"}),
    frozenset({"部分", "局部", "区段"}),
    frozenset({"结果", "成绩"}),
    frozenset({"行动", "活动", "行为"}),
    frozenset({"公众", "民众"}),
    frozenset({"会议", "委员会"}),
    frozenset({"水平", "水准"}),
    frozenset({"位置", "地位"}),
    frozenset({"教育", "训练"}),
    frozenset({"研究", "调查"}),
    frozenset({"力", "力量", "体力", "武力", "权力"}),
    frozenset({"价值", "价格"}),
    frozenset({"中心", "中心点"}),
)

_PUNCT_RE = re.compile(r"[\s（）()【】\[\]、,，;；.．…·]+")
_TOKEN_SPLIT_RE = re.compile(r"[；;、,，]")

# Grammatical function chars: bigrams containing one of these read as
# syntax, not shared semantics (e.g. 政治上的 vs 经济上的 -> "上的").
_FUNCTION_CHARS = set("的了之在于是和与或及被把着过们个很都")


def norm_gloss(s: str) -> str:
    return _PUNCT_RE.sub("", s or "")


def gloss_tokens(s: str) -> list[str]:
    return [t for t in (norm_gloss(p) for p in _TOKEN_SPLIT_RE.split(s or "")) if t]


def _bigrams(s: str) -> set[str]:
    return {s[i : i + 2] for i in range(len(s) - 1)}


def conflict_reason(a: str, b: str) -> str | None:
    """Human-readable reason when two quiz option glosses read too alike.

    Operates on bare gloss text (no POS prefix). Flags: substring
    containment, 2-char bigram overlap (function-char bigrams ignored),
    exact gloss-token overlap and curated synonym-group co-occurrence.
    """
    na, nb = norm_gloss(a), norm_gloss(b)
    if not na or not nb:
        return "empty gloss"
    if na in nb or nb in na:
        return f"substring overlap {na!r}~{nb!r}"
    shared = {
        bg
        for bg in _bigrams(na) & _bigrams(nb)
        if bg[0] not in _FUNCTION_CHARS and bg[1] not in _FUNCTION_CHARS
    }
    if shared:
        return f"bigram overlap {sorted(shared)}"
    ta, tb = set(gloss_tokens(a)), set(gloss_tokens(b))
    if ta & tb:
        return f"shared gloss token {sorted(ta & tb)}"
    for grp in SYNONYM_GROUPS:
        ga, gb = ta & grp, tb & grp
        if ga and gb:
            return f"synonym group {sorted(ga)}~{sorted(gb)} in {sorted(grp)}"
    return None


def options_conflict(a: str, b: str) -> bool:
    return conflict_reason(a, b) is not None


def _pick_distractors(
    *,
    deck_id: str,
    word: str,
    meaning: str,
    pool_all: list[str],
) -> list[str]:
    target_gloss = gloss_text(meaning)
    target_len = ulen(target_gloss)
    target_head = target_gloss.split("；")[0][:2]

    candidates = [m for m in pool_all if m != meaning]
    clean = [m for m in candidates if _is_clean_distractor(m)]
    if len(clean) >= 3:
        candidates = clean

    # Avoid near-duplicate prefix glosses (e.g. "一致；和谐" vs "一致；联合")
    distinct_prefix = [
        m for m in candidates if gloss_text(m).split("；")[0][:2] != target_head
    ]
    if len(distinct_prefix) >= 3:
        candidates = distinct_prefix

    # Drop candidates whose gloss reads too alike the target (bigram / token /
    # synonym-group overlap), e.g. probably 大概；很可能 vs perhaps 也许；可能.
    unrelated = [
        m for m in candidates if not options_conflict(target_gloss, gloss_text(m))
    ]

    rng = random.Random(f"{deck_id}:{word}")

    def shuffled(items: list[str]) -> list[str]:
        out = sorted(set(items))
        rng.shuffle(out)
        return out

    # Prefer similar gloss length so correct answer doesn't stand out by length
    near_len = [m for m in unrelated if abs(ulen(gloss_text(m)) - target_len) <= 3]
    rest = [m for m in unrelated if m not in set(near_len)]
    ordered = shuffled(near_len) + shuffled(rest)

    picked: list[str] = []
    for cand in ordered:
        # The 3 distractors must also be mutually distinguishable.
        if any(options_conflict(gloss_text(cand), gloss_text(p)) for p in picked):
            continue
        picked.append(cand)
        if len(picked) == 3:
            break
    if len(picked) < 3:
        raise SystemExit(
            f"not enough conflict-free distractors for {word} pos={meaning_pos_prefix(meaning)}"
        )
    return picked


def default_mnemonic(word: str, meaning: str) -> str:
    """兜底助记已废弃：无精修数据时返回空，避免「X记Y」式无意义助记。"""
    return ""


def word_id(prefix: str, index: int) -> str:
    return f"{prefix}_{index + 1:04d}"


def build_entries(
    words: list[str],
    ecdict: dict[str, dict[str, str]],
    enrich: dict[str, dict],
    *,
    deck_id: str,
    id_prefix: str,
    meanings_override: dict[str, str] | None = None,
) -> list[dict]:
    draft: list[dict] = []
    meanings_override = meanings_override or {}
    for w in words:
        row = ecdict.get(w) or {}
        ov = enrich.get(w, {})
        meaning = (
            ov.get("meaning")
            or meanings_override.get(w)
            or parse_meaning(row.get("translation") or "")
        )
        if not meaning:
            raise SystemExit(f"cannot parse meaning for {w}")
        syllables = ov.get("syllables") or spelling_syllables(w)
        if "".join(syllables).lower() != w.lower():
            syllables = spelling_syllables(w)
        stress_index = ov.get("stressIndex")
        if stress_index is None:
            stress_index = map_stress_index(w, syllables)
        ipa_us = normalize_ipa_slash(ov.get("ipaUs") or ov.get("ipa") or to_us_ipa(w))
        if not ipa_us:
            ipa_us = normalize_ipa_slash(to_us_ipa(w))
        ipa_uk = normalize_ipa_slash(ov.get("ipaUk") or to_uk_ipa(w))
        if not ipa_uk:
            ipa_uk = ipa_us
        mnemonic = ov.get("mnemonic") or default_mnemonic(w, meaning)
        draft.append(
            {
                "word": w,
                "syllables": syllables,
                "stressIndex": stress_index,
                "ipa": ipa_us,
                "ipaUs": ipa_us,
                "ipaUk": ipa_uk,
                "meaning": meaning,
                "mnemonic": mnemonic,
            }
        )

    by_pos: dict[str, list[str]] = {}
    for d in draft:
        p = meaning_pos_prefix(d["meaning"])
        by_pos.setdefault(p, []).append(d["meaning"])
    for p, extras in FALLBACK_DISTRACTORS.items():
        by_pos.setdefault(p, [])
        for e in extras:
            if e not in by_pos[p]:
                by_pos[p].append(e)

    out: list[dict] = []
    for i, d in enumerate(draft):
        w = d["word"]
        meaning = d["meaning"]
        p = meaning_pos_prefix(meaning)
        pool = [m for m in by_pos.get(p, []) if m != meaning]
        ov = enrich.get(w, {})
        if ov.get("distractors"):
            dist = ov["distractors"]
        else:
            if len(pool) < 3:
                raise SystemExit(f"not enough distractors for {w} pos={p}")
            dist = _pick_distractors(
                deck_id=deck_id,
                word=w,
                meaning=meaning,
                pool_all=pool,
            )
            if len(set(dist)) < 3:
                raise SystemExit(f"could not pick 3 unique distractors for {w}")
        item: dict = {
            "id": word_id(id_prefix, i),
            "deckId": deck_id,
            "word": w,
            "syllables": d["syllables"],
            "stressIndex": d["stressIndex"],
            "ipa": d["ipa"],
            "ipaUs": d["ipaUs"],
            "ipaUk": d["ipaUk"],
            "meaning": meaning,
            "distractors": dist,
            "mnemonic": d["mnemonic"],
            "thresholdMs": calc_threshold_ms(w),
        }
        if ov.get("audioUrl"):
            item["audioUrl"] = ov["audioUrl"]
        out.append(item)
    return out


def write_pack(path: Path, meta: dict, words: list[dict]) -> None:
    if meta.get("totalCount") != len(words):
        raise SystemExit(f"totalCount {meta.get('totalCount')} != {len(words)}")
    pack = {"meta": meta, "words": words}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
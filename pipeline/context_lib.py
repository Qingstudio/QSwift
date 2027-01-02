"""例句语境与熟词僻义：生成侧规范化 + 校验（validate_pack / enrich 共用）。"""
from __future__ import annotations

import re
from typing import Any

EXAMPLE_EN_MAX_CHARS = 140
EXAMPLE_WORD_MIN = 8
EXAMPLE_WORD_MAX = 18

MARKDOWN_OR_CTRL_RE = re.compile(r"[*_`#\[\]|>]|\x00|[\r\n]")
EN_TOKEN_RE = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?")

# 从 token 尾部尝试剥离的常见屈折词尾（长优先）
_STRIP_SUFFIXES = (
    "ingly",
    "ness",
    "ment",
    "ings",
    "ied",
    "ies",
    "ing",
    "est",
    "ers",
    "ed",
    "er",
    "es",
    "ly",
    "s",
)


def meaning_gloss_body(text: str) -> str:
    """去掉词性前缀，保留释义正文。"""
    t = (text or "").strip()
    if ". " in t:
        return t.split(". ", 1)[1].strip()
    return t


def en_word_count(sentence: str) -> int:
    return len(EN_TOKEN_RE.findall(sentence or ""))


def is_clean_plain_text(text: str) -> bool:
    if not text or not isinstance(text, str):
        return False
    if text != text.strip():
        return False
    return MARKDOWN_OR_CTRL_RE.search(text) is None


def _lemma_stems(lemma: str) -> set[str]:
    w = (lemma or "").strip().lower()
    if not w:
        return set()
    stems = {w}
    if w.endswith("e") and len(w) > 2:
        stems.add(w[:-1])
    if w.endswith("y") and len(w) > 2:
        stems.add(w[:-1])
    return stems


def token_matches_lemma(token: str, lemma: str) -> bool:
    """例句 token 是否为目标词原形或常见屈折（大小写不敏感）。"""
    tok = (token or "").strip().lower().strip("'")
    if not tok:
        return False
    lemmas = {lemma.strip().lower()}
    stems = _lemma_stems(lemma)
    if tok in lemmas or tok in stems:
        return True
    base = tok
    for suf in _STRIP_SUFFIXES:
        if base.endswith(suf) and len(base) > len(suf) + 1:
            cand = base[: -len(suf)]
            if cand in lemmas or cand in stems:
                return True
            if cand + "e" in lemmas:
                return True
            if lemma.endswith("y") and cand + "y" in lemmas:
                return True
    for stem in stems:
        if len(stem) >= 3 and tok.startswith(stem) and len(tok) <= len(stem) + 4:
            return True
    return False


def example_contains_target(example_en: str, lemma: str) -> bool:
    for token in EN_TOKEN_RE.findall(example_en or ""):
        if token_matches_lemma(token, lemma):
            return True
    return False


def rare_meaning_duplicates_main(rare_line: str, meaning: str) -> bool:
    r = (rare_line or "").strip()
    m = (meaning or "").strip()
    if not r or not m:
        return False
    if r == m:
        return True
    return meaning_gloss_body(r) == meaning_gloss_body(m)


def normalize_enrichment_payload(raw: dict[str, Any], *, meaning: str) -> dict[str, Any] | None:
    """解析 LLM / 本地映射 JSON，失败返回 None。"""
    if not isinstance(raw, dict):
        return None
    out: dict[str, Any] = {}
    ex = raw.get("example")
    if ex is not None:
        if not isinstance(ex, dict):
            return None
        en = str(ex.get("en") or "").strip()
        zh = str(ex.get("zh") or "").strip()
        if en and zh:
            out["example"] = {"en": en, "zh": zh}
    rare = raw.get("rareMeanings")
    if rare is not None:
        if not isinstance(rare, list):
            return None
        lines: list[str] = []
        for item in rare[:2]:
            s = str(item or "").strip()
            if not s:
                continue
            if rare_meaning_duplicates_main(s, meaning):
                continue
            if s not in lines:
                lines.append(s)
        out["rareMeanings"] = lines
    elif "example" in out:
        out["rareMeanings"] = []
    return out or None


def validate_word_example(item: dict[str, Any]) -> list[str]:
    """校验词条上的 example 字段（仅当存在时）。"""
    errs: list[str] = []
    wid = item.get("id", "?")
    word = str(item.get("word") or "")
    ex = item.get("example")
    if ex is None:
        return errs
    if not isinstance(ex, dict):
        return [f"{wid}: example must be object"]
    en = str(ex.get("en") or "")
    zh = str(ex.get("zh") or "")
    if not en or not zh:
        errs.append(f"{wid}: example.en/zh required when example present")
        return errs
    if len(en) > EXAMPLE_EN_MAX_CHARS:
        errs.append(f"{wid}: example.en > {EXAMPLE_EN_MAX_CHARS} chars")
    if not is_clean_plain_text(en) or not is_clean_plain_text(zh):
        errs.append(f"{wid}: example must be plain text (no markdown/newlines)")
    wc = en_word_count(en)
    if not (EXAMPLE_WORD_MIN <= wc <= EXAMPLE_WORD_MAX):
        errs.append(f"{wid}: example.en word count {wc} not in {EXAMPLE_WORD_MIN}-{EXAMPLE_WORD_MAX}")
    if not example_contains_target(en, word):
        errs.append(f"{wid}: example.en missing target word {word!r}")
    return errs


def validate_word_rare_meanings(item: dict[str, Any]) -> list[str]:
    errs: list[str] = []
    wid = item.get("id", "?")
    meaning = str(item.get("meaning") or "")
    rare = item.get("rareMeanings")
    if rare is None:
        return errs
    if not isinstance(rare, list):
        return [f"{wid}: rareMeanings must be array"]
    if len(rare) > 2:
        errs.append(f"{wid}: rareMeanings at most 2 entries")
    for line in rare:
        s = str(line or "").strip()
        if not s:
            errs.append(f"{wid}: rareMeanings must not contain empty strings")
            continue
        if ". " not in s:
            errs.append(f"{wid}: rareMeanings entry must be POS. gloss: {s!r}")
        if rare_meaning_duplicates_main(s, meaning):
            errs.append(f"{wid}: rareMeanings duplicates meaning: {s!r}")
    return errs
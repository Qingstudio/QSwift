#!/usr/bin/env python3
"""Stage 3 · 真人原声开源语料检索与原始音频缓存（Wikimedia Commons / Lingua Libre）。

职责单一：只负责「按单词 + 口音标签」检索候选录音、解析 CC 署名元数据、
把原始音频文件下载到本地缓存目录；不做任何音频质检（见 ffmpeg_qc.py）。

数据来源（均托管于 Wikimedia Commons，可再分发）：
1. Wiktionary 发音文件：`En-us-<word>.ogg`（美音）/ `En-uk-<word>.ogg`、`En-gb-<word>.ogg`（英音），
   文件名自带口音标签，单词语音干净，是最优先的「带标签母语者录音」。
2. Lingua Libre 方言录音：`LL-Q7979-<speaker>-<word>.wav`（Q7979 = British English，英音）。
3. Lingua Libre 通用英语录音：`LL-Q1860 (eng)-<speaker>-<word>.wav`。
   Lingua Libre 通用条目不带口音元数据，因此只会为
   `human_speakers.json` 中已人工试听并标注口音的录音者所用（宁缺毋滥，绝不把美音错标成英音）。

所有网络请求都带断点缓存（`pipeline/.cache/human_search.json`），重复运行不重复请求。
仅依赖 Python 标准库。
"""
from __future__ import annotations

import hashlib
import html
import json
import random
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable

ROOT = Path(__file__).resolve().parents[2]
CACHE_ROOT = ROOT / "pipeline" / ".cache"
SEARCH_CACHE = CACHE_ROOT / "human_search.json"
RAW_CACHE_DIR = CACHE_ROOT / "raw_human"
SPEAKER_MAP_PATH = Path(__file__).resolve().parent / "human_speakers.json"

COMMONS_API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = (
    "minimalist-vocab-audio-pipeline/1.0 "
    "(offline vocab audio build; contact: dev@example.org)"
)

SEARCH_TTL_SECONDS = 30 * 24 * 3600
MAX_CANDIDATES_PER_WORD = 6

# Lingua Libre 使用的语言 / 方言 Q 编号（已用 wikidata 核实）
LL_BRITISH_ENGLISH_QID = "Q7979"
LL_ENGLISH_QID = "Q1860"

LICENSE_URLS = {
    "cc by-sa 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
    "cc by-sa 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
    "cc by 4.0": "https://creativecommons.org/licenses/by/4.0/",
    "cc by 3.0": "https://creativecommons.org/licenses/by/3.0/",
    "cc by 3.0 us": "https://creativecommons.org/licenses/by/3.0/us/",
    "cc0": "https://creativecommons.org/publicdomain/zero/1.0/",
    "public domain": "https://creativecommons.org/publicdomain/mark/1.0/",
}

AUDIO_EXT_RE = re.compile(r"\.(ogg|oga|opus|wav|flac|mp3)$", re.IGNORECASE)


def _log(msg: str) -> None:
    print(f"[human-sources] {msg}", flush=True)


# ---------------------------------------------------------------------------
# 网络请求（带指数退避重试；Commons 搜索集群偶尔返回 too-busy）
# ---------------------------------------------------------------------------

class NetworkError(RuntimeError):
    pass


def _http_get_json(url: str, retries: int = 5, timeout: float = 30.0) -> dict[str, Any]:
    last_err = ""
    for attempt in range(retries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = resp.read().decode("utf-8", errors="replace")
            data = json.loads(body)
            if isinstance(data, dict) and data.get("error"):
                info = str(data["error"].get("code", "")) + " " + str(data["error"].get("info", ""))
                if "too busy" in info.lower() or "ratelimit" in info.lower() or "429" in info:
                    last_err = info
                    time.sleep(min(12.0, (1.6 ** attempt) + random.random() * 0.4))
                    continue
                raise NetworkError(f"API error: {info}")
            return data
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as e:
            last_err = str(e)
            time.sleep(min(8.0, (1.5 ** attempt) + random.random() * 0.3))
    raise NetworkError(f"GET failed after {retries} attempts: {last_err}")


def _download_file(url: str, dest: Path, retries: int = 4, timeout: float = 60.0) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    last_err = ""
    for attempt in range(retries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                ctype = (resp.headers.get("Content-Type") or "").lower()
                data = resp.read()
            if not data or "text/html" in ctype:
                raise NetworkError(f"unexpected response content-type={ctype!r} bytes={len(data)}")
            tmp.write_bytes(data)
            tmp.replace(dest)
            return
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            last_err = str(e)
            if tmp.exists():
                tmp.unlink(missing_ok=True)
            time.sleep(min(6.0, (1.5 ** attempt) + random.random() * 0.3))
    raise NetworkError(f"download failed after {retries} attempts: {last_err}")


# ---------------------------------------------------------------------------
# 元数据解析
# ---------------------------------------------------------------------------

def _strip_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw or "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def _extract_speaker(artist_html: str, filename: str) -> str:
    # Lingua Libre 文件名：LL-Q<lang>-<speaker>-<word>.wav
    m = re.match(r"^LL-Q\d+(?:\s*\([^)]*\))?-([^-]+)-", filename)
    if m:
        return m.group(1).strip()
    # Wiktionary 发音文件：Artist 字段通常是上传者链接
    m = re.search(r"Speaker:\s*<a[^>]*>([^<]+)</a>", artist_html or "")
    if m:
        return html.unescape(m.group(1)).strip()
    links = re.findall(r"<a[^>]*>([^<]+)</a>", artist_html or "")
    if links:
        return html.unescape(links[-1]).strip()
    plain = _strip_html(artist_html)
    return plain or "Wikimedia Commons contributor"


def normalize_license(short_name: str) -> str:
    s = _strip_html(short_name or "")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def license_url_for(license_name: str) -> str | None:
    return LICENSE_URLS.get(license_name.lower().strip())


def license_allowed(license_name: str) -> bool:
    low = license_name.lower().strip()
    if not low:
        return False
    return (
        low.startswith("cc by")
        or low.startswith("cc0")
        or low.startswith("public domain")
        or low.startswith("pd")
    )


# ---------------------------------------------------------------------------
# 搜索缓存
# ---------------------------------------------------------------------------

class SearchCache:
    def __init__(self, path: Path = SEARCH_CACHE, refresh: bool = False):
        self.path = path
        self.refresh = refresh
        self.data: dict[str, Any] = {}
        if path.is_file():
            try:
                self.data = json.loads(path.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, OSError):
                self.data = {}
        self.dirty = False

    @staticmethod
    def key(word: str, accent: str) -> str:
        # Commons 搜索对时态/大小写不敏感，统一小写即可复用
        return f"{accent}:{word.strip().lower()}"

    def get(self, word: str, accent: str) -> list[dict[str, Any]] | None:
        if self.refresh:
            return None
        item = self.data.get(self.key(word, accent))
        if not item:
            return None
        if time.time() - float(item.get("ts", 0)) > SEARCH_TTL_SECONDS:
            return None
        return list(item.get("candidates", []))

    def put(self, word: str, accent: str, candidates: list[dict[str, Any]]) -> None:
        self.data[self.key(word, accent)] = {"ts": time.time(), "candidates": candidates}
        self.dirty = True

    def flush(self) -> None:
        if not self.dirty:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(self.data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        tmp.replace(self.path)
        self.dirty = False


# ---------------------------------------------------------------------------
# 候选检索
# ---------------------------------------------------------------------------

def _parse_search_pages(payload: dict[str, Any]) -> list[dict[str, Any]]:
    pages = payload.get("query", {}).get("pages", {})
    out: list[dict[str, Any]] = []
    for page in pages.values():
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        out.append(
            {
                "title": page.get("title", ""),
                "url": info.get("url", ""),
                "descriptionUrl": info.get("descriptionurl", ""),
                "mime": info.get("mime", ""),
                "size": int(info.get("size") or 0),
                "extmetadata": info.get("extmetadata", {}) or {},
            }
        )
    return out


def _commons_search(query_expr: str, limit: int = 20) -> list[dict[str, Any]]:
    params = {
        "action": "query",
        "format": "json",
        "generator": "search",
        "gsrnamespace": "6",
        "gsrlimit": str(limit),
        "gsrsearch": f"filetype:audio {query_expr}",
        "prop": "imageinfo",
        "iiprop": "url|mime|size|extmetadata",
        "iiextmetadatafilter": "Artist|LicenseShortName|Credit",
    }
    url = f"{COMMONS_API}?{urllib.parse.urlencode(params)}"
    return _parse_search_pages(_http_get_json(url))


def _escape_word_for_title(word: str) -> str:
    return re.escape(word.strip())


def _commons_accent_candidates(word: str, accent: str) -> list[dict[str, Any]]:
    """Wiktionary 风格的带口音标签发音文件：文件名必须精确等于 单词，不带短语。"""
    w = word.strip()
    prefixes = ["En-us"] if accent == "us" else ["En-uk", "En-gb"]
    exact = re.compile(
        rf"^(?:{'|'.join(prefixes)})-{_escape_word_for_title(w)}(?: \(\d+\))?\.(?:ogg|oga|opus|wav|flac|mp3)$",
        re.IGNORECASE,
    )
    found: list[dict[str, Any]] = []
    for prefix in prefixes:
        # 用 intitle 收窄，再在本地做精确文件名匹配，避免命中 "En-us-might makes right.ogg"
        for page in _commons_search(f'intitle:"{prefix}-{w}"', limit=12):
            base = page["title"].replace("File:", "")
            if not exact.match(base):
                continue
            if not AUDIO_EXT_RE.search(base):
                continue
            found.append(
                {
                    "title": page["title"],
                    "sourceFile": base,
                    "url": page["url"],
                    "descriptionUrl": page["descriptionUrl"],
                    "mime": page["mime"],
                    "size": page["size"],
                    "source": "commons-accent",
                    # 大小写精确匹配的候选排前（区分字母 A 的 En-us-A.ogg 与冠词 a 的 En-us-a.ogg）
                    "caseExact": base.startswith(f"{prefix}-{w}.") or base.startswith(f"{prefix}-{w} ("),
                    "license": normalize_license(
                        page["extmetadata"].get("LicenseShortName", {}).get("value", "")
                    ),
                    "artistHtml": page["extmetadata"].get("Artist", {}).get("value", ""),
                }
            )
        time.sleep(0.25)
    return found


def _lingualibre_candidates(word: str, accent: str) -> list[dict[str, Any]]:
    """Lingua Libre 录音：方言标签条目直接采用；通用英语条目仅接受人工标注过口音的录音者。"""
    w = word.strip()
    patterns: list[tuple[str, str]] = []
    if accent == "uk":
        patterns.append((f"LL-Q{LL_BRITISH_ENGLISH_QID}", "lingualibre-dialect"))
    patterns.append((f"LL-Q{LL_ENGLISH_QID} (eng)", "lingualibre-speaker-map"))

    found: list[dict[str, Any]] = []
    seen: set[str] = set()
    seen_speakers: set[str] = set()
    for tag, source in patterns:
        for page in _commons_search(f'intitle:"{tag}" intitle:"{w}"', limit=20):
            base = page["title"].replace("File:", "")
            m = re.match(
                rf"^({re.escape(tag)})-([^-]+)-{_escape_word_for_title(w)}\.wav$",
                base,
                re.IGNORECASE,
            )
            if not m:
                # 只接受精确单词（如 "state"，不接受 "state of mind"）
                continue
            if base in seen:
                continue
            seen.add(base)
            license_name = normalize_license(
                page["extmetadata"].get("LicenseShortName", {}).get("value", "")
            )
            artist_html = page["extmetadata"].get("Artist", {}).get("value", "")
            speaker = m.group(2).strip()
            if source == "lingualibre-speaker-map":
                mapped = _speaker_accent_for(speaker)
                if mapped != accent:
                    continue
            seen_speakers.add(speaker)
            found.append(
                {
                    "title": page["title"],
                    "sourceFile": base,
                    "url": page["url"],
                    "descriptionUrl": page["descriptionUrl"],
                    "mime": page["mime"],
                    "size": page["size"],
                    "source": source,
                    "caseExact": True,
                    "license": license_name,
                    "artistHtml": artist_html,
                }
            )
        time.sleep(0.25)
    return found[:MAX_CANDIDATES_PER_WORD]


def _speaker_accent_for(speaker: str) -> str | None:
    """读取人工试听标注的录音者口音映射（human_speakers.json）。"""
    if not SPEAKER_MAP_PATH.is_file():
        return None
    try:
        data = json.loads(SPEAKER_MAP_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    speakers = data.get("speakers", {}) if isinstance(data, dict) else {}
    entry = speakers.get(speaker)
    if isinstance(entry, dict):
        accent = entry.get("accent")
        return accent if accent in ("us", "uk") else None
    if entry in ("us", "uk"):
        return entry
    return None


def _candidate_from_page(item: dict[str, Any], word: str, accent: str) -> dict[str, Any] | None:
    license_name = item["license"]
    if not license_allowed(license_name):
        return None
    ext = Path(item["sourceFile"]).suffix.lower().lstrip(".")
    if not AUDIO_EXT_RE.search("." + ext):
        return None
    speaker = _extract_speaker(item["artistHtml"], item["sourceFile"])
    return {
        "word": word,
        "accent": accent,
        "title": item["title"],
        "sourceFile": item["sourceFile"],
        "url": item["url"],
        "descriptionUrl": item["descriptionUrl"],
        "mime": item["mime"],
        "ext": ext,
        "size": item["size"],
        "speaker": speaker,
        "license": license_name,
        "licenseUrl": license_url_for(license_name),
        "source": item["source"],
        "caseExact": bool(item.get("caseExact", True)),
    }


def search_candidates(
    word: str,
    accent: str,
    cache: SearchCache | None = None,
) -> list[dict[str, Any]]:
    """返回按优先级排序的候选录音（已过滤许可协议，尚未下载）。"""
    cache = cache or SearchCache()
    cached = cache.get(word, accent)
    if cached is not None:
        return cached

    ordered: list[dict[str, Any]] = []
    try:
        raw = _commons_accent_candidates(word, accent) + _lingualibre_candidates(word, accent)
    except NetworkError as e:
        _log(f"search failed word={word} accent={accent}: {e}")
        return []

    seen: set[str] = set()
    for item in raw:
        if item["title"] in seen:
            continue
        seen.add(item["title"])
        cand = _candidate_from_page(item, word, accent)
        if cand:
            ordered.append(cand)

    # 同一优先级内：大小写精确匹配优先，其次来源优先级（commons-accent 先于 lingualibre）
    source_rank = {"commons-accent": 0, "lingualibre-dialect": 1, "lingualibre-speaker-map": 2}
    ordered.sort(
        key=lambda c: (source_rank.get(c["source"], 9), 0 if c.get("caseExact", True) else 1)
    )
    ordered = ordered[:MAX_CANDIDATES_PER_WORD]

    cache.put(word, accent, ordered)
    return ordered


# ---------------------------------------------------------------------------
# 原始音频下载缓存
# ---------------------------------------------------------------------------

def raw_cache_path(candidate: dict[str, Any], cache_dir: Path = RAW_CACHE_DIR) -> Path:
    digest = hashlib.sha1(candidate["title"].encode("utf-8")).hexdigest()[:16]
    return cache_dir / candidate["accent"] / f"{digest}.{candidate['ext']}"


def download_candidate(
    candidate: dict[str, Any],
    cache_dir: Path = RAW_CACHE_DIR,
    on_log: Callable[[str], None] | None = None,
) -> Path | None:
    """下载原始录音到本地缓存目录；命中缓存直接复用。"""
    dest = raw_cache_path(candidate, cache_dir)
    if dest.is_file() and dest.stat().st_size > 0:
        return dest
    try:
        _download_file(candidate["url"], dest)
        return dest
    except NetworkError as e:
        if on_log:
            on_log(f"download failed {candidate['sourceFile']}: {e}")
        return None

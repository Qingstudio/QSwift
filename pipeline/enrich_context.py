#!/usr/bin/env python3
"""词包 example / rareMeanings 批量富化：API 或 --map 本地表；断点续跑 + 限流。
产出 pipeline/enrichments/context_overlays/<deckId>.json，合并见 apply_context_enrichment.py。"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

PIPE = Path(__file__).resolve().parent
ROOT = PIPE.parent
sys.path.insert(0, str(PIPE))

from context_lib import (  # noqa: E402
    example_contains_target,
    is_clean_plain_text,
    normalize_enrichment_payload,
    validate_word_example,
    validate_word_rare_meanings,
)

OVERLAY_DIR = PIPE / "enrichments" / "context_overlays"
CACHE_DIR = PIPE / ".cache"
DEFAULT_MODEL = "gpt-4o-mini"

SYSTEM_PROMPT = (
    "四六级/考研词汇教研。只输出 JSON："
    '{"example":{"en":"","zh":""},"rareMeanings":[]}. '
    "example.en 地道高频、8~18 词、含目标词屈折、无 Markdown；zh 简洁准确。"
    "rareMeanings 0~2 条熟词僻义（形如 v. 挪用；拨出），无则 []，勿硬凑、勿重复主释义。"
)


def build_user_prompt(word: str, meaning: str, exam_text: str) -> str:
    return (
        f"word: {word}\n"
        f"meaning: {meaning}\n"
        f"examMeaning: {exam_text}\n"
        "只输出 JSON 对象。"
    )


def load_json(path: Path, default: object) -> object:
    if not path.is_file():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


def save_json_atomic(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def extract_json_object(text: str) -> dict | None:
    text = (text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        obj = json.loads(text)
        return obj if isinstance(obj, dict) else None
    except json.JSONDecodeError:
        m = re.search(r"\{[\s\S]*\}", text)
        if not m:
            return None
        try:
            obj = json.loads(m.group(0))
            return obj if isinstance(obj, dict) else None
        except json.JSONDecodeError:
            return None


class RateLimiter:
    def __init__(self, min_interval: float) -> None:
        self._min = min_interval
        self._lock = threading.Lock()
        self._last = 0.0

    def wait(self) -> None:
        if self._min <= 0:
            return
        with self._lock:
            now = time.monotonic()
            delay = self._min - (now - self._last)
            if delay > 0:
                time.sleep(delay)
            self._last = time.monotonic()


def chat_completion(
    *,
    base_url: str,
    api_key: str,
    model: str,
    word: str,
    meaning: str,
    exam_text: str,
    limiter: RateLimiter,
) -> dict | None:
    limiter.wait()
    url = base_url.rstrip("/") + "/chat/completions"
    body = json.dumps(
        {
            "model": model,
            "temperature": 0.35,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": build_user_prompt(word, meaning, exam_text)},
            ],
        },
        ensure_ascii=False,
    ).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
            "User-Agent": "minimalist-vocab-context-enrich/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as e:
        print(f"[api] {word}: {e}", file=sys.stderr)
        return None
    choices = payload.get("choices") or []
    if not choices:
        return None
    content = choices[0].get("message", {}).get("content", "")
    return extract_json_object(str(content))


def qc_payload(item: dict, payload: dict[str, object]) -> list[str]:
    fake = {**item, **payload}
    errs = validate_word_example(fake) + validate_word_rare_meanings(fake)
    ex = payload.get("example") or {}
    en = str((ex or {}).get("en") or "")
    if en and not example_contains_target(en, str(item.get("word") or "")):
        errs.append("example missing word")
    if en and not is_clean_plain_text(en):
        errs.append("example.en not clean")
    return errs


def enrich_one(
    item: dict,
    *,
    local_map: dict[str, dict],
    base_url: str,
    api_key: str,
    model: str,
    limiter: RateLimiter,
    use_api: bool,
) -> tuple[dict[str, object] | None, str | None]:
    w = str(item.get("word") or "")
    meaning = str(item.get("meaning") or "")
    exam_text = str((item.get("examMeaning") or {}).get("text") or meaning)
    raw: dict | None = local_map.get(w) or local_map.get(w.lower())
    if raw is None and use_api:
        raw = chat_completion(
            base_url=base_url,
            api_key=api_key,
            model=model,
            word=w,
            meaning=meaning,
            exam_text=exam_text,
            limiter=limiter,
        )
    if raw is None:
        return None, "no_data"
    norm = normalize_enrichment_payload(raw, meaning=meaning)
    if not norm:
        return None, "normalize_failed"
    errs = qc_payload(item, norm)
    if errs:
        return None, ";".join(errs)
    if "rareMeanings" not in norm:
        norm["rareMeanings"] = []
    return norm, None


def main() -> int:
    parser = argparse.ArgumentParser(description="Batch enrich example + rareMeanings")
    parser.add_argument("pack", type=Path, help="词包 JSON 路径")
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--only", nargs="*", default=[], help="仅处理这些 word id / lemma")
    parser.add_argument("--map", type=Path, default=None, help="本地 word → {example,rareMeanings} 映射 JSON")
    parser.add_argument("--base-url", default=os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1"))
    parser.add_argument("--model", default=os.environ.get("OPENAI_MODEL", DEFAULT_MODEL))
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--rpm", type=float, default=30.0, help="API 每分钟请求上限（近似）")
    parser.add_argument("--force", action="store_true", help="忽略已完成断点重新生成")
    args = parser.parse_args()

    pack_path = args.pack if args.pack.is_absolute() else ROOT / args.pack
    data = load_json(pack_path, {})
    if not isinstance(data, dict) or not data.get("words"):
        print(f"invalid pack: {pack_path}", file=sys.stderr)
        return 1
    deck_id = str(data.get("meta", {}).get("id") or pack_path.stem.replace("pack_", ""))

    local_map: dict[str, dict] = {}
    if args.map:
        mp = args.map if args.map.is_absolute() else ROOT / args.map
        blob = load_json(mp, {})
        if isinstance(blob, dict):
            local_map = {str(k).lower(): v for k, v in blob.get("words", blob).items() if isinstance(v, dict)}

    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    use_api = bool(api_key)
    if not use_api and not local_map:
        print("需要 --map 或 OPENAI_API_KEY", file=sys.stderr)
        return 1

    overlay_path = OVERLAY_DIR / f"{deck_id}.json"
    overlay: dict = load_json(overlay_path, {"meta": {"deckId": deck_id}, "words": {}})  # type: ignore[assignment]
    words_store: dict[str, dict] = overlay.setdefault("words", {})

    state_path = CACHE_DIR / f"context_enrich_{deck_id}.json"
    state = load_json(state_path, {"completed": {}, "failed": {}})
    completed: dict = state.setdefault("completed", {})

    only_set = {x.lower() for x in args.only}
    todo: list[dict] = []
    for item in data["words"]:
        w = str(item.get("word") or "")
        if only_set and w.lower() not in only_set and str(item.get("id") or "").lower() not in only_set:
            continue
        if not args.force and w in words_store and w in completed:
            continue
        todo.append(item)
    if args.limit is not None:
        todo = todo[: args.limit]

    if not todo:
        print(f"[{deck_id}] nothing to do ({len(words_store)} cached)")
        return 0

    min_interval = 60.0 / args.rpm if args.rpm > 0 else 0.0
    limiter = RateLimiter(min_interval)
    print(f"[{deck_id}] enrich {len(todo)} words (api={use_api}, workers={args.workers})")

    def task(item: dict) -> tuple[str, dict[str, object] | None, str | None]:
        w = str(item.get("word") or "")
        payload, err = enrich_one(
            item,
            local_map=local_map,
            base_url=args.base_url,
            api_key=api_key,
            model=args.model,
            limiter=limiter,
            use_api=use_api,
        )
        return w, payload, err

    ok = fail = 0
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {pool.submit(task, it): it for it in todo}
        for fut in as_completed(futures):
            w, payload, err = fut.result()
            if payload is not None:
                words_store[w] = payload
                completed[w] = {"at": time.time()}
                ok += 1
                print(f"  OK {w}")
            else:
                state.setdefault("failed", {})[w] = err or "unknown"
                fail += 1
                print(f"  FAIL {w}: {err}", file=sys.stderr)
            save_json_atomic(overlay_path, overlay)
            save_json_atomic(state_path, state)

    print(f"[done] ok={ok} fail={fail} → {overlay_path}")
    return 0 if fail == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
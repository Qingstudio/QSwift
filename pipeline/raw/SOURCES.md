# Pipeline raw data sources

| File | Source | License |
|---|---|---|
| `kylebing_cet4.jsonl` | [KyleBing/english-vocabulary](https://github.com/KyleBing/english-vocabulary) (`full_line_jsonl/simple/正序/四级.jsonl`, derived from `kajweb/dict`) | BSD-3-Clause |
| `kylebing_cet6.jsonl` | [KyleBing/english-vocabulary](https://github.com/KyleBing/english-vocabulary) (`full_line_jsonl/simple/正序/六级.jsonl`, derived from `kajweb/dict`) | BSD-3-Clause |
| `ecdict.csv` | [skywind3000/ECDICT](https://github.com/skywind3000/ECDICT) | MIT |
| `cmudict.dict` | [cmusphinx/cmudict](https://github.com/cmusphinx/cmudict) | BSD-style |
| `ipa-dict/en_US.txt` | [open-dict-data/ipa-dict](https://github.com/open-dict-data/ipa-dict) (`data/en_US.txt`) | MIT |
| `ipa-dict/en_UK.txt` | [open-dict-data/ipa-dict](https://github.com/open-dict-data/ipa-dict) (`data/en_UK.txt`) | MIT |

## Deck definitions

- **Challenge 100 (`pack_challenge_100.json`)**: ECDICT `cet4` tag, ascending BNC rank (top 100 lemmas) + 100 curated enrichments + US/UK dual IPA (ipa-dict, espeak-ng fallback) + Kokoro-82M US/UK builtin mp3s.
- **音标课堂音频**: 48 音标提示音 + 例词（`phonicsData` + `phonemeQuizExamples` 去重）由 Kokoro-82M 合成美/英双口音，清单见 `src/data/phoneticsAudio.ts`。
- **CET-4 高频核心词 (`pack_cet4_core.json`)**: KyleBing CET-4 deduplicated single-token alpha lemmas (**4,539** words) sorted by ECDICT BNC rank ascending, taking the **top 2,000** (`c4_0001`–`c4_2000`).
- **CET-4 完整大纲 (`pack_cet4_full.json`)**: KyleBing CET-4 full syllabus deduplicated single-token alpha lemmas (**4,539** words, `c4f_0001`–`c4f_4539`); the core deck is its exact prefix.
- **CET-6 纯增量 (`pack_cet6_core.json`)**: KyleBing CET-6 lemmas **not** in CET-4 (**2,117** words), sorted by ECDICT BNC rank ascending.
- **CET-6 完整大纲 (`pack_cet6_full.json`)**: KyleBing CET-6 full syllabus deduplicated single-token alpha lemmas (**3,990** words, includes 1,873 words overlapping with CET-4), sorted by ECDICT BNC rank ascending.

Note: KyleBing files are kept for personal/friends & open-source use. If redistributing commercially in an app store, re-verify upstream gloss provenance.

## Stage 2 数据源补充

- 双音标来自 `open-dict-data/ipa-dict`（MIT，缓存于 `pipeline/sources/cache/en_US.txt` / `en_UK.txt`）。
- 词源/词根线索来自 Wiktionary / `kaikki.org` Wiktextract English JSONL（CC BY-SA 4.0，缓存于 `pipeline/sources/cache/kaikki_en.jsonl.gz`，逐行流式过滤输出 `kaikki_filtered.jsonl`）。
- 完整许可与署名要求见仓库根目录 `DATA_SOURCES.md`。

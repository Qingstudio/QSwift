# 数据与音频来源声明（DATA_SOURCES）

极简背词的词库、双音标、词根/词源与离线音频均由开源数据在构建期清洗固化（`pipeline/`）。
运行时不请求第三方词典服务；`static/data/pack_*.json` 为离线衍生产物。

## 一、数据源与许可协议

| 数据源 | 协议 | 用途 | 署名 / 合规要求 |
|---|---|---|---|
| [skywind3000/ECDICT](https://github.com/skywind3000/ECDICT) | **MIT** | 基础词表底表：`cet4` / `cet6` 标签、`bnc` / `frq` 词频、`exchange` 词形变化、中文释义与 `phonetic` 兜底音标 | 保留原始版权与 MIT 许可声明；衍生产物中注明来源 ECDICT |
| [open-dict-data/ipa-dict](https://github.com/open-dict-data/ipa-dict) | **MIT** | 美式 `en_US.txt` 与英式 `en_UK.txt` 精确音标映射表；缺失词回退 ECDICT `phonetic` 或本地 `espeak-ng` | 保留原始版权与 MIT 许可声明；衍生产物中注明来源 ipa-dict |
| [Wiktionary](https://www.wiktionary.org/) · [kaikki.org Wiktextract](https://kaikki.org/dictionary/English/) | **CC BY-SA 4.0** | 逐行流式过滤四六级目标词，提取词源文本（`etymology_text`）、派生/相关词（`derived` / `related`）与释义线索，用于构建 `morphemeHint`、`rootId` / `roots` 与 `etymologyNote` | **必须署名**（Wiktionary 贡献者 / kaikki.org Wiktextract），注明 CC BY-SA 4.0 许可并附协议链接；基于其数据产生的词源/词根衍生内容以 CC BY-SA 4.0 兼容方式提供，不得移除署名 |
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)（经 `kokoro-onnx` 运行） | **Apache-2.0** | 神经 TTS 音频：100 词体验包 + 音标课堂的双口音内置 mp3（美音 `af_heart` / 英音 `bf_emma`） | 保留 Apache-2.0 许可与 NOTICE；衍生音频随应用分发时附带来源说明。模型与推理运行时不打进应用包 |
| [KyleBing/english-vocabulary](https://github.com/KyleBing/english-vocabulary) | BSD-3-Clause | 四六级考纲词目与结构化中文释义（`pipeline/raw/kylebing_cet4.jsonl` / `kylebing_cet6.jsonl`，上游派生自 kajweb/dict） | 保留 BSD-3-Clause 版权声明；商业分发前需复核上游释义来源 |
| [cmusphinx/cmudict](https://github.com/cmusphinx/cmudict) | BSD-style | 音节切分与重音位置参考（`pipeline/raw/cmudict.dict`） | 保留原始版权声明 |

> 音频仅以 24kbps / 22.05kHz / 单声道 mp3 形式随 `static/audio/builtin/` 分发。

## 二、数据用途与处理边界

1. **ECDICT**：作为四六级词频、词形与中文释义的底表；`bnc` 与 `frq`（COCA）综合排序决定词包顺序及「CET-4 核心高频」的 Top 1800 截取。考纲成员以 KyleBing 四六级词目为准，ECDICT 提供标签与词频特征。
2. **ipa-dict**：为每个词条提供双口音音标 `ipaUs` / `ipaUk`；缺失时按 `ipa-dict → ECDICT phonetic → espeak-ng` 顺序兜底，构建后双 IPA 覆盖率 100%。
3. **Wiktionary / kaikki.org Wiktextract**：`kaikki_en.jsonl.gz` 体积约 534 MB（解压后数 GB），`pipeline/sources/kaikki_stream.py` 采用**逐行流式读取 + 目标词集合 O(1) 哈希过滤**，绝不整文件加载；仅保留四六级目标词（~6,600 词）的词源/词族线索，输出缓存 `pipeline/sources/cache/kaikki_filtered.jsonl`。
4. **Kokoro-82M**：仅用于合成离线发音音频，不参与词义与音标生成。

### 四六级四包 + 考研包定义

| 词包 | 文件 | 说明 |
|---|---|---|
| CET-4 核心高频 | `static/data/pack_cet4_core.json` | 四级考纲按 BNC/COCA 综合词频截取前 1,800 词 |
| CET-4 考纲全量 | `static/data/pack_cet4_full.json` | 四级考纲全部词汇（4,539 词） |
| CET-6 进阶增量 | `static/data/pack_cet6_inc.json` | 六级考纲严格剔除全部四级词（与 `cet4_full` 零交集） |
| CET-6 完整词库 | `static/data/pack_cet6_full.json` | 四级 + 六级完整考纲词库（核心高频为全量的精确子集） |
| 考研考纲全量 | `static/data/pack_kaoyan_full.json` | 考研英语考纲全部词汇（5,039 词，2027 大纲口径，与四六级重合约 90%） |

`morphemeHint`、`rootId` / `roots`、`etymologyNote`、`examMeaning`、`fullMeanings` 与 `distractors` 全部在构建期固化到词包 JSON，前端运行时不联网、不做实时推导。

## 三、应用内署名

应用「设置 → 关于与数据来源」展示精简署名（与本文档对齐）：

- 词表 · 词频 · 词形：ECDICT（MIT）
- 双音标：open-dict-data / ipa-dict（MIT）
- 词源 · 词根：Wiktionary · kaikki.org Wiktextract（CC BY-SA 4.0）
- 离线音频：Kokoro-82M（Apache-2.0）

## 四、复现与缓存管理

```bash
# 拉取/补齐数据源（已下载文件自动跳过，支持种子复制已有 raw 文件）
python3 pipeline/sources/fetch_sources.py --all

# 逐行流式过滤 kaikki JSONL，产出轻量词源缓存（已存在则跳过）
python3 pipeline/sources/kaikki_stream.py

# 重建四六级四包与词根同源索引、干扰项
python3 pipeline/build_packs.py
```

- 缓存目录：`pipeline/sources/cache/`（可重新下载，不入库）。
- 原始底表：`pipeline/raw/`（KyleBing、ECDICT、CMUdict）。
- 人工精选增强：`pipeline/enrichments/`（`rare_senses.json` 熟词僻义、`morpheme_overrides.json` 构词覆盖、`etymology_notes.json` 词源典故）。

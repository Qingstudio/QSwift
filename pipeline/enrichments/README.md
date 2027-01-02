# 词库 enrichments

- `rare_senses.json`：典型「熟词僻义」人工精选（`pos` / `rare` / `common`），构建时生成 `examMeaning.rareSense` 与「熟词僻义」标记。
- `meaning_overrides.json`：整词 `fullMeanings` 修订（ECDICT/题库结构无法解析的常用词，如 it/a/i）。
- `morpheme_overrides.json`：关键构词拆解覆盖（`hint` / `rootId` / `rootMeaning` / `disableAuto`），避免自动拆分的牵强附会。
- `etymology_notes.json`：历史典故式词源短注（<=50 字），仅用于有记忆趣味/典故的词条。
- `context_overlays/`：批量生成的 `example` / `rareMeanings` 覆盖层（`pipeline/enrich_context.py` 产出，`apply_context_enrichment.py` 写回词包）。
- `batches/`：全部词的精修助记（`vocab-enrichment-v1` 模板，100 词/批，词集与词包对齐）。新管线与 `apply_batch_mnemonics.py` 均会加载其中非空 `mnemonic`（优先级：批次精修 > 词根 hint 压缩 > 空）。

四六级四包由 `python3 pipeline/build_packs.py` 生成（重建时自动带上 batches 助记）；
对现有词包做助记清理/写回用 `python3 pipeline/apply_batch_mnemonics.py`。模板与覆盖方式见根目录 `DATA_SOURCES.md`。
`100 词闪电挑战包` 的秘诀/干扰项仍由 `pipeline/challenge_100_enrichments.json` 提供（`apply_batch_mnemonics.py` 不改写该包）。

# 词库 enrichments

- `rare_senses.json`：典型「熟词僻义」人工精选（`pos` / `rare` / `common`），构建时生成 `examMeaning.rareSense` 与「熟词僻义」标记。
- `morpheme_overrides.json`：关键构词拆解覆盖（`hint` / `rootId` / `rootMeaning` / `disableAuto`），避免自动拆分的牵强附会。
- `etymology_notes.json`：历史典故式词源短注（<=50 字），仅用于有记忆趣味/典故的词条。
- `batches/`：历史 100 词/批模板（旧管线遗留，新管线不强制使用）。

四六级四包由 `python3 pipeline/build_packs.py` 生成；模板与覆盖方式见根目录 `DATA_SOURCES.md`。
`100 词闪电挑战包` 的秘诀/干扰项仍由 `pipeline/challenge_100_enrichments.json` 提供。

# P0-01 · 清理 CET 词义与选项，阻止占位符进入题库

请直接修复词库生产链和受影响的成品，按 `prompts/optimization/README.md` 共同执行约定实施。先读 `docs/HANDOFF.md` 的 P14，保留挑战包近期的干扰项修复，不要重做音频。

## 复现和定位

扫描 `static/data/pack_*.json` 的 `meaning`、`examMeaning`、`fullMeanings`、助记和三项干扰词。评审时四级全量有 7 个占位正解、21 道含占位干扰项的题；六级完整包分别为 7、20。用当前数据重新统计，跨包按 lemma 去重。

检查 `pipeline/build_packs.py` 缺义回退及干扰项生成、`pipeline/distractor_lib.py`、`pipeline/validate_pack.py`、`pipeline/audit_distractors.py` 和 `tests/deck/packQuality.test.ts`。

## 实施

1. 在生成源层建立可复现的词义修订，优先处理 and、hello、hi、elephant、deer、me、him。核对 it/IT、a、be、in、have 等常用义、词性和词典标记残留。用可核对的来源，不凭空编释义；无法确定时报告并阻止不合格成品发布。
2. 先确定正解再生成干扰项。词性改变时同步考点、完整义项、助记和候选池。候选不足时明确报错，不能删除词条凑数、沿用错词性或把占位文本当合法答案。区分别名碰撞与同题歧义。
3. 在校验器和回归测试加入缺义、占位、脏标记、同题选项冲突样例。只重建受影响的 CET 包，检查无关字段差异，保留既有 ID、词表成员、音标、音频关联和已审定的熟词僻义。

## 验收

- 五包正解和干扰项均无占位；四包词数仍为 1800、4539、2117、6656，包含和去重关系不变。抽查以上词在列表、题面和反馈的显示。
- 运行 `npm run test:py`、`npm run validate:pack`、`npm run audit:pack`，另对四个 CET 包分别运行 `python3 pipeline/audit_distractors.py <词包路径>`。区分实质问题与可解释的审计误报，报告修复前后计数及未解决项。

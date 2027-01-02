# P13 · CET-4 / CET-6 全量词库管线（首发后）

你是词库产线工程师。在 100 词包已验证后，按 SPEC §5 做正式词书。本步结束时 App 选择器应能加载 CET-4；CET-6 至少完成去重词表与 pack 骨架。

## 必读

- SPEC §5 全文
- P03 校验器
- P12 音频脚本

## 必须完成

1. 合法获取 ECDICT CSV、CMUdict。在 `pipeline/raw/` 记录来源与许可证。
2. 五步管线脚本化：
   - cet4 / cet6 抽词
   - CET-6 去掉已在 CET-4 出现的词
   - 音节/重音：CMUdict 优先，pyphen 兜底
   - meaning / mnemonic / distractors：按 100 词/批的 JSON schema 生成。若本环境无大模型 API，则输出待填模板 + 已完成的 100 词经验规则，并停在「可人工/另一次 AI 填批次」状态，不要编造 4500 条劣质释义冒充完成
   - thresholdMs 自动烘焙
   - 校验：必填、秘诀≤25、stressIndex、干扰项查重与词性前缀、IPA
3. 产出 `pack_cet4_core.json`、`pack_cet6_core.json`
4. 音频按 P12 脚本扩到全量，文件进 CDN 目录规划 `pipeline/dist/audio/`，并生成 audioUrl 规则说明。全量音频可分批，但脚本必须能断点续跑。
5. App：cet4_core `available: true` 后，首页可切换；进度仍稀疏，禁止把 4500 词写入初始 progress。
6. 人工抽检表：至少 5% 词条，记录不合格率。目标 <2%。

## 禁止

- 未校验通过就标记 available
- 用 edge-tts 批量生产

## 验收

- [ ] 校验器对已生成 pack 通过
- [ ] 切换 CET-4 后能开组学习
- [ ] progress 仍稀疏
- [ ] 更新 HANDOFF 与抽检记录

完成后停止。

# P03 · 落地 100 词闪电挑战包静态数据与 Deck Adapter

你是词库数据工程师。交付可被 App 读取的 `challenge_100` 词书。先不要做 CET-4/6 全量，不要接 TTS 生产（那是 P12）。

## 必读

- `/Users/san/Documents/10-ai/minimalist-vocab`
- SPEC §2.1 WordItem、§5
- ARBITRATION C04/C08/C15/C16
- 原型 `prototype/v10.html` 里的 22 个样例词，仅作字段风格参考，不要把原型里混词性干扰项带进正式数据

## 必须完成

1. 产出 `static/data/pack_challenge_100.json`，结构：
   ```json
   {
     "meta": { "id": "challenge_100", "name": "100词闪电挑战包", "totalCount": 100, "isBuiltinOffline": true },
     "words": [ WordItem, ... 恰好 100 条 ]
   }
   ```
2. 选词规则：四级高频词。若你能合法取得 ECDICT，则按 BNC/COCA 词频取 cet4 最高频 100；若取不到，用公认四级高频词补齐 100，并在 HANDOFF 标明「词频源待 P13 用 ECDICT 复核」。
3. 每条必须有：id, deckId, word, syllables, stressIndex, ipa, meaning, distractors[3], mnemonic, thresholdMs, audioUrl 可暂空。
4. id 规则：`c100_0001` … `c100_0100`
5. meaning 格式：`词性. 中文`，中文核心义 ≤10 字。允许两个近义，用 `；` 分隔，对齐原型。
6. distractors 必须与 meaning **同一词性前缀**，且不得与正确答案重复。
7. mnemonic 不含 `💡` 前缀，长度 ≤25 个汉字/字符（按 Unicode 字数，标点计入）。
8. thresholdMs 必须用 `min(5400, 3600 + max(0, len-5)*180)` 现算，禁止手填拍脑袋。
9. syllables 拼回必须等于原词（忽略大小写）。stressIndex 落在 `[0, syllables.length)`。
10. ipa 用美音，包在 `/.../` 内。
11. 写 `pipeline/validate_pack.py` 或 `pipeline/validate-pack.ts`，自动检查第 3–10 条，失败非 0 退出。对 100 词跑通。
12. 实现 `src/adapters/deck/loadDeck.ts`：
    - `listDecks()` 返回三项：challenge_100、cet4_core、cet6_core
    - cet4/cet6 若尚无 pack，标记 `available: false`
    - `loadDeck(deckId)` 读取对应 JSON
13. CET 选择器可以显示，但点未就绪词书时首页轻提示「即将推出」，不切换当前可学词书。

## 质量底线

- 不要出现原型里 `adapt` 那种跨词性干扰
- 不要用「选项A/B/C」敷衍
- 100 词必须能直接支撑 4 选 1

## 禁止

- 不要改 core 计分
- 不要做五屏 UI
- 不要下载来路不明的盗版词库包；ECDICT / CMUdict 可以

## 验收

- [ ] JSON 恰好 100 词
- [ ] 校验脚本通过
- [ ] loadDeck('challenge_100') 在 H5 能读到
- [ ] 更新 HANDOFF：词表来源、校验命令、抽检 10 词样例

完成后停止。

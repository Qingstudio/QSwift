# 极简背词 · 分步执行 Prompt 包

把本目录整包交给执行 AI。每次只跑 **一个** Prompt，跑完按验收清单自检，再开下一手。

## 每次会话必须同时提供

1. 本 README
2. `SPEC-v1.0.7.md`
3. `ARBITRATION.md`
4. 原型 `/Users/san/Downloads/v10.html`（或项目内 `prototype/v10.html`）
5. 当前仓库（P01 除外）
6. 上一手留下的 `docs/HANDOFF.md`（P01 除外）

把目标 Prompt 全文粘贴给 AI，并明确说：

> 严格按该 Prompt 施工。算法以 SPEC v1.0.7 为准，视觉以 v10.html 为准，冲突以 ARBITRATION.md 为准。不要做 Prompt 范围外的事。

## 建议工程目录

```
/Users/san/Documents/10-ai/minimalist-vocab
```

P01 会创建该目录。若你改路径，后续所有 Prompt 里的路径一起改。

## 执行顺序（不可跳步合并）

| 顺序 | 文件 | 可否并行 | 依赖 |
|---|---|---|---|
| 0 | 先读 README + SPEC + ARBITRATION | — | — |
| 1 | `P01-scaffold.md` | 否 | 无 |
| 2 | `P02-core-engine.md` | 可与 P03 数据准备并行，但不要和 UI Prompt 并行 | P01 |
| 3 | `P03-deck-data.md` | 可与 P02 并行 | P01 |
| 4 | `P04-audio-adapter.md` | 否 | P01、P03 |
| 5 | `P05-ui-shell-home.md` | 否 | P01、P02、P03 |
| 6  | `P06-ui-list.md` | 否 | P05、P04（音频可先 TTS 兜底） |
| 7 | `P07-ui-quiz.md` | 否 | P06 |
| 8 | `P08-ui-summary-phonetics.md` | 否 | P07 |
| 9 | `P09-settings-backup-webdav.md` | 否 | P05、P02 |
| 10 | `P10-integration-qa.md` | 否 | P01–P09 |
| 11 | `P11-android-apk.md` | 否 | P10 |
| 12 | `P12-pipeline-audio-prod.md` | 可在 P03 之后任意时刻 | P03 |
| 13 | `P13-pipeline-cet-full.md` | v1 首发后 | P12 |

**禁止**把 P05–P09 一次性丢给同一个无仓库上下文的新会话。UI 必须在 core 冻结 API 之后做。

## 推荐并行

- 会话 A：P02 核心引擎
- 会话 B：P03 100 词 JSON
- 两者都完成后，再开 P04 / P05

## 每手结束你要检查

- 是否改了 Prompt 禁止改的文件
- `src/core` 是否出现 `uni` / `vue` / `plus`
- 是否更新了 `docs/HANDOFF.md`
- 是否用原型对照了当前屏，而不是「大概像」

## 首发最小可玩闭环

P01 → P02 → P03 → P05 → P06 → P07 → P08 → P10
音频可先 TTS；P04 / P09 / P11 / P12 决定能不能当正式安卓包。


文件
先读 README + SPEC + ARBITRATION
- [ ] P01-scaffold.md
- [ ] P02-core-engine.md
P03-deck-data.md
P04-audio-adapter.md
P05-ui-shell-home.md
P06-ui-list.md
P07-ui-quiz.md
P08-ui-summary-phonetics.md
P09-settings-backup-webdav.md
P10-integration-qa.md
P11-android-apk.md
P12-pipeline-audio-prod.md
P13-pipeline-cet-full.md
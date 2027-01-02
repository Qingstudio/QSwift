# P1-01 · 让用户看懂答对、答错与不计次

按 `prompts/optimization/README.md` 共同执行约定实施。沿用 P1-03 的动作语义和 P1-07 的计时结果，不在 UI 重新判分。

## 复现和定位

故意选错 government，当前同屏出现「回答正确」「回答有误」；放弃也可能显示「回答正确」。核对 `src/utils/{quizOptionVisual,quizOptionLayout,quizFeedback}.ts`、`src/components/quiz/{OptionListView,OptionGridView,WordStageCard}.vue` 和 `src/pages/quiz/quiz.vue`。

## 实施

1. 保留「用户选对」「用户选错」「系统揭示正解」三种不同语义，别把前后两种合并为同一文案。答错时标「你的选择」「正确答案」；未选择直接看答案只标正解。颜色、符号和文字共同传达，不依赖红绿。
2. 单词区用一行短反馈解释本次结果。例如「答对 · 1/2，30 分钟后再测」「已掌握 · 2/2」「抽查通过」「已用提示 · 本次不计」「冷却中 · 本次不计」「复测通过」「已安排复测」。从核心结果和作答上下文生成，区分慢答、重测、提示及冷却；星标不遮盖计分原因。
3. 列表和宫格共用反馈模型。未答时不暴露答案；答后不发生大幅跳动。极速保留短闪节奏，不增加强制停顿；不计次原因在可读的回顾位置保留。

## 验收

扩展 `tests/utils/quizOptionVisual.test.ts` 与 `quizOptionLayout.test.ts`，覆盖快答、慢答、提示、冷却、误选、放弃、星标、复测和保级。两布局实际点按检查，答错或放弃时绝不出现「回答正确」。相同操作前后计分、队列和日志不因文案变化而改变。

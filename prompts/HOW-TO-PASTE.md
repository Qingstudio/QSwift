# 给执行 AI 的开场白（每次复制）

把下面整段贴在目标 Prompt 前面：

```
你正在实现「极简背词 Minimalist Vocab」。
工程根目录：/Users/san/Documents/10-ai/minimalist-vocab
请先阅读并遵守：
- /Users/san/Downloads/minimalist-vocab-prompts/SPEC-v1.0.7.md
- /Users/san/Downloads/minimalist-vocab-prompts/ARBITRATION.md
- /Users/san/Downloads/v10.html
若工程已存在，再读 /Users/san/Documents/10-ai/minimalist-vocab/docs/HANDOFF.md

规则：
1. 只做本次 Prompt 范围内的工作。
2. 算法/存储/同步以 SPEC v1.0.7 为准；视觉以 v10.html 为准；冲突以 ARBITRATION.md 为准。
3. 不要改冻结契约，不要提前做后续 Prompt。
4. 结束时更新 docs/HANDOFF.md，并按本次验收清单逐条自检。
```

然后粘贴某一个 `Pxx-....md` 的全文。

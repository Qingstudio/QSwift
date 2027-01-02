# P02 · 实现 src/core 纯 TypeScript 引擎（含单测）

你是核心引擎工程师。只实现无平台依赖的 `src/core/` 与 `tests/core/`。不做 Vue 页面，不做 uni API。

## 必读

- 仓库：`/Users/san/Documents/10-ai/minimalist-vocab`
- `docs/SPEC-v1.0.7.md` §2、§6.1
- `docs/ARBITRATION.md` 全文，尤其 B/C 表
- `docs/HANDOFF.md`

## 必须导出的模块（名字可微调，但职责必须齐）

1. `types.ts`：完整落地 SPEC §2.1 + `StorageRoot`。可增加会话态类型，但不得改冻结字段含义。
2. `threshold.ts`：`calcThresholdMs(word: string): number`
3. `progress.ts`：
   - 稀疏读取：无记录则默认 Pool 3 / validHits 0
   - `upsertProgress` 只在交互后写入
   - `countMastered(progress)` = pool===1 的条数
   - 所有 progress 变更刷新 `updatedAt` 与根上 `progressUpdatedAt`
4. `storage.ts`：纯函数层，负责创建默认根对象、校验 schemaVersion===1、settings 与 progress 分戳更新。真正 `uni.setStorageSync` 放到 adapters，core 只接收 `StorageIO` 接口：
   ```ts
   export interface StorageIO {
     get(key: string): string | null;
     set(key: string, value: string): void;
   }
   ```
5. `scheduler.ts`：
   - 输入：词书 WordItem[]、progress、mode=`all|pool1|pool2|pool3`、groupSize=10|20、now
   - 输出：本组 wordId[] + 各池就绪计数 + 可选 warning
   - 默认配比 50/30/20，四舍五入后用缺额回填：冷却外 Pool 2 → Pool 3 → Pool 1
   - 默认配比禁止抽冷却中 Pool 2
   - 10 词目标：Pool2=5, Pool3=3, Pool1=2
   - 20 词目标：Pool2=10, Pool3=6, Pool1=4
   - 专项模式只从对应池取；纯 Pool 2 且全冷却时返回 warning「当前全部待加强词均在 30 分钟冷却中」，仍可返回这些冷却词供练手
6. `quiz.ts`：
   - `judgeAnswer(...)` 返回 `QuizAnswerResult` + 更新后的 WordProgress 快照
   - 严格四重 isFastValid
   - 冷却仅在 validHits===1 时检查
   - Pool 1 答错：pool=2, validHits=1
   - 星标：首次答对 requeue，第二次答对才算通过；星标通过本身不自动 +validHits，validHits 仍只在 isFastValid 时增加
   - 导出 `applyForgotRollback(snapshot)`：恢复 pool、validHits、**lastValidHitAt**、掌握量
7. `session.ts`：
   - 列表左滑掌握 + 补词 + 2.8s 撤回快照
   - 撤回必须移除补入词并把原词插回原 index，组长度回到 10/20
   - 右滑只切换 isStarred
8. `backup.ts`：导出根对象 JSON 字符串；导入时校验 schemaVersion、字段完整性、deckId 合法；失败不覆盖。
9. `settings.ts`：只改 settings 时只碰 `settingsUpdatedAt`

## 单测必须覆盖（至少）

- 新用户 100 词全 Pool 3 时，10 词组全部来自 Pool 3
- Pool 2 全冷却时，默认配比 0 个冷却 Pool 2，由 Pool 3/1 回填
- 专项 Pool 2 全冷却给出 warning
- 0→1 有效命中写入 lastValidHitAt
- 1→2 未满 30 分钟：isCooldownBlocked，validHits 仍为 1
- 1→2 满 30 分钟：晋升 Pool 1
- 记错了回滚 lastValidHitAt 为命中前值
- 左滑撤回后组长度不变、补入词回到候补
- 稀疏存储：初始化 progress 长度为 0
- 改 pauseMs 不改变 progressUpdatedAt
- thresholdMs 公式与上限 5400
- 导入非法 JSON 被拒绝

用假时钟注入 `now`，禁止测试依赖真实等待 30 分钟。

## 禁止

- `src/core` 出现 `uni` / `window` / `plus` / `vue`
- 初始化把 100 词全写入 progress
- 实现 UI、音频、WebDAV 网络

## 验收

- [ ] `npx vitest run` 或项目等价命令全绿
- [ ] 上述用例都在
- [ ] 更新 `docs/HANDOFF.md`：列出 core 导出 API，给后续 UI Prompt 调用

完成后停止。

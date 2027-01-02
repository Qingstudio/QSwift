# HANDOFF · P02 核心引擎

## 完成项

- `src/core/` 纯 TypeScript 引擎（无 `uni` / `vue` / `plus` / `window`）
- 模块：`types`、`constants`、`threshold`、`progress`、`storage`、`settings`、`scheduler`、`quiz`、`session`、`backup`，统一由 `src/core/index.ts` 导出
- `tests/core/` 覆盖 P02 要求的调度、计分、冷却、撤回、稀疏存储、设置分戳、threshold、备份校验等用例
- `npm test` 全绿

## Core 导出 API（供 UI / adapters 调用）

| 模块 | 主要符号 | 用途 |
|---|---|---|
| `types` | `WordItem`, `WordProgress`, `StorageRoot`, `QuizAnswerResult`, `ScheduleMode`, `ScheduleResult`, … | 契约类型 |
| `constants` | `STORAGE_KEY`, `COOLDOWN_MS`, `DEFAULT_DECK_ID` | 常量 |
| `threshold` | `calcThresholdMs(word)` | 快速反应上限 |
| `progress` | `getEffectivePool`, `getEffectiveValidHits`, `isPool2InCooldown`, `countMastered`, `upsertProgress` | 稀疏进度读写 |
| `storage` | `StorageIO`, `createDefaultStorageRoot`, `loadStorageRoot`, `saveStorageRoot`, `assertStorageRoot`, `applyProgressChange` | 根对象与 IO 契约 |
| `settings` | `updateSettings(root, patch, now)` | 仅更新 `settingsUpdatedAt` |
| `scheduler` | `scheduleGroup`, `pickReplenishWord` | §2.2 抽组 / 候补补词 |
| `quiz` | `judgeAnswer`, `applyForgotRollback`, `makeProgressSnapshot` | 4 选 1 判定与记错了回滚 |
| `session` | `swipeMaster`, `applyListSwipeUndo`, `toggleStar` | 列表左滑掌握+撤回、右滑星标 |
| `backup` | `exportStorageJson`, `importStorageJson` | §6.1 导入导出校验 |

### 调度示例

```ts
import { scheduleGroup } from "@/core";

const { wordIds, readyCounts, warning } = scheduleGroup({
  words: deckWords,
  progress: root.progress,
  mode: "all", // all | pool1 | pool2 | pool3
  groupSize: root.settings.groupSize,
  now: Date.now(),
});
```

### 作答示例

```ts
import { judgeAnswer } from "@/core";

const { result, progress } = judgeAnswer({
  word,
  progress: getProgressEntry(root.progress, word.id) ?? null,
  isCorrect,
  elapsedMs,
  usedIpaHint,
  isRetest,
  isStarred,
  starredCorrectCountInSession,
  now: Date.now(),
  deviceId: root.deviceId,
});
```

持久化请通过 `saveStorageRoot(adapterIO, root)`；`uni.setStorageSync` 放在 `src/adapters/storage`（P05/P09 尚未实现）。

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm test
```

## 已知缺口（P02 段）

- 尚无 storage / audio 适配器与五屏 UI
- `pickReplenishWord` 复用 `scheduleGroup` 逻辑，UI 集成时若遇边角 case 再补集成测

## 下一手建议（P02 段）

- **P04** 音频适配器（可与 P05 并行）
- **P05** 起 UI：只调 `@/core`，禁止页面内手写升降级/抽词

---

# HANDOFF · P03 词库与 Deck Adapter

## 完成项

- **`static/data/pack_challenge_100.json`**：100 词闪电挑战包（`c100_0001`…`c100_0100`）
- **词表**：ECDICT `cet4` + BNC 升序 Top 100（`pipeline/raw/SOURCES.md`）。生成脚本 `pipeline/build_challenge_100.py`；校验 `pipeline/validate_pack.py`（`npm run validate:pack`）
- **`src/adapters/deck/loadDeck.ts`**：`listDecks()` 三项；`cet4_core` / `cet6_core` 为 `available: false`
- **`pipeline/challenge_100_enrichments.json`**：100 条 mnemonic
- 首页临时验证：`loadDeck('challenge_100')` 显示词数（P05 换正式选择器）

## 验证

```bash
python3 pipeline/validate_pack.py   # 或 npm run validate:pack
npm test                            # 含 tests/deck/loadDeck.test.ts
npm run dev:h5                      # 副文案「100词闪电挑战包 · 100 词已加载」
```

## 抽检 10 词

| id | word | meaning | mnemonic |
|---|---|---|---|
| c100_0001 | government | n. 政府；内阁 | gov像官府，ern管政=政府 |
| c100_0007 | against | prep. 反对；对着 | a对抗gainst=反对靠着 |
| c100_0012 | local | adj. 地方性的；当地的 | loc地方+al=当地本地 |
| c100_0015 | fact | n. 事实；真实性 | fact事实，真相当作真 |
| c100_0025 | council | n. 会议；委员会 | coun议+cil集合=委员会 |
| c100_0036 | available | adj. 可利用的；可获得的 | avail有用+able=可获得 |
| c100_0050 | continue | v. 继续；延续 | con继续+tin持=持续 |
| c100_0063 | community | n. 社区；公社 | com共+mun服务=社区 |
| c100_0074 | act | n. 行动；行为 | act行动，扮演法案 |
| c100_0100 | experience | n. 经历；经验 | ex出+peri试=经历经验 |

## P03 缺口

- `audioUrl` 空（P04/P12）
- 释义/干扰项质量待 **P13** ECDICT 全量管线与人工抽检复核

## 下一手

- **P05**（词书选择器 + 未就绪「即将推出」）；列表页接音频见 **P06**

---

# HANDOFF · P04 音频适配器

## 完成项

- **`src/adapters/audio/`**：单例播放、四级兜底链、按组预取、本地路径解析
- **`static/audio/builtin/`**：目录就绪，**尚无 mp3**（见 `scripts/make-placeholder-audio.md`）
- **`tests/audio/`**：文件名 hash、兜底顺序、InnerAudio 单例只创建一次
- `npm test` 全绿

## 当前 100 词音频策略（P12 后）

| 项目 | 状态 |
|---|---|
| `pack_challenge_100.json` | 每条 `audioFile` + `audioHash`（100/100） |
| `static/audio/builtin/` | **100** 个 mp3，合计约 **299 KB**（24kbps / 22.05kHz / mono） |
| 播放实际路径 | **builtin mp3** →（无 CDN 时跳过）→ **TTS 末级** |
| 产线 | `pipeline/audio/` · `npm run synth:audio` |

## 对外 API（`@/adapters/audio`）

| 函数 | 说明 |
|---|---|
| `playWord(word, opts?)` | 按链播放：缓存 → builtin → CDN → TTS；不抛未捕获异常 |
| `stop()` | 停止 mp3 + 取消 TTS |
| `prefetchGroup(words)` | 后台并发 `uni.downloadFile` / H5 Cache Storage |
| `resolveLocalPath(word)` | 解析缓存或 builtin 的 mp3 URL；无则 `mp3Url: null` |
| `setPlaybackContext(words, index)` | 播放时预解析下一词本地路径 |
| `buildAudioFilename` / `parseAudioFilename` | `{wordId}_{hash6}.mp3` 工具 |

词条可带可选字段 `audioFile` 或 `audioHash`（P12 回写 pack），与 SPEC §4.1 对齐。

### 列表页接线（P06）

```ts
import { playWord, stop, prefetchGroup, setPlaybackContext } from "@/adapters/audio";

await prefetchGroup(groupWords);
await playWord(word);
setPlaybackContext(groupWords, index);
```

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm test
npm run dev:h5   # 控制台可手动 playWord（完整 UI 在 P06）
```

- H5 点播一词：应听到 TTS 或哔声占位，无红错
- 连续 `playWord` 切换 10 词：无「重复 createInnerAudioContext」类错误（单测已覆盖）

## 下一手

- **P06** 扫读列表 UI + 音频播放
- **P12** 生产 100 个 builtin mp3 后，HANDOFF 改为「默认 mp3，TTS 末级」

---

# HANDOFF · P05 设计壳 + 首页

## 完成项

- **`src/adapters/storage/`**：`createUniStorageIO` + `bootstrapStorageRoot`（启动无数据写默认 `StorageRoot`）
- **`src/state/appStorage.ts`**：全局 `storageRoot`；`App.vue` / 首页 `initAppStorage()`
- **`src/components/DeviceShell.vue`**：H5 ≥501px 复刻 375×812 手机壳 + `.kbd-bar` 快捷键说明
- **`src/pages/index/index.vue`**：首页 1:1 对齐 `prototype/v10.html` `#screen-home`；顶栏词书选择 + 音标胶囊 + ⚙（C01）
- **`src/components/SettingsDrawer.vue`**：空壳「设置与数据」+ 关闭（P09 填内容）
- **`src/pages/list/list.vue`**：占位列表；「开始本组」经 `scheduleGroup` 写入 `src/state/activeGroup.ts` 后跳转
- 调度与掌握量 **仅调 `@/core`**：`scheduleGroup`、`updateSettings`、`countMasteredInDeck`（`src/utils/deckMastered.ts`）

## 「候补 N 词」定义（P05 冻结）

| 状态 | 公式 |
|---|---|
| 无进行中本组 | `readyCounts.pool1 + pool2 + pool3`（当前词书、`scheduleGroup(mode:'all')` 分类就绪总数） |
| 有进行中本组（从列表返回未结算） | `词书总词数 − activeGroup.wordIds.length` |

词池 chip 数字：`pool1/2/3` 用 `readyCounts`；「推荐配比」用 `mode:'all'` 预览的 **`wordIds.length`**（本组将抽实际词数，C02）。

Pool 2 专项且全冷却：展示 scheduler `warning` 文案（C06/C13 允许开始）。

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm test
npm run dev:h5
```

### 验收对照（与 `prototype/v10.html` 并排）

1. 浏览器宽度 ≥501px：灰底 + 居中 375 壳 + 底部快捷键条。
2. 新用户：掌握 **0 / 100**，进度尺 0%，无黑底里程碑横幅（非 97）。
3. 顶栏右侧：**音标课堂** 描边；`phoneticsPassed` 改 `true`（devtools 改 storage）后变 **音标已通关** 实心黑。
4. 切 **20 词/组**：仅 `settings.groupSize` 变更；底钮 **开始本组 20 词 →**（C13）。
5. 点开始：进入 `pages/list/list`，标题 **本组 N 词**，N 与调度一致；控制台 `[P05] active group wordIds` 可核对。
6. ⚙：打开抽屉空壳，可关闭。

### 截图说明（建议）

| 文件 | 内容 |
|---|---|
| `docs/screenshots/p05-home-wide.png` | 桌面宽屏手机壳 + 首页全貌 |
| `docs/screenshots/p05-home-zero.png` | 0/100 里程碑与四池 chip |
| `docs/screenshots/p05-settings-drawer.png` | ⚙ 抽屉空壳 |

（截图需本地 `npm run dev:h5` 后手工截取；仓库未提交二进制图。）

## 下一手

- **P06**：列表扫读、五键控制条、`playWord` / `prefetchGroup`

---

# HANDOFF · P06 扫读与静谧跟读清单

## 完成项

- **`src/pages/list/list.vue`**：对齐 `prototype/v10.html` `#screen-list`（顶栏、五键条、手势提示、行结构、底 CTA）
- **`src/components/ListScanRow.vue`**：左缘 28px 不跟滑、横滑锁定阈值、左滑掌握 / 右滑星标（C09 不降级）
- **Core 接线**：`swipeMaster` / `applyListSwipeUndo` / `toggleStar` / `updateSettings`；组 `wordIds` 与 `StorageRoot` 同步经 `activeGroup` + `saveAppStorageRoot`
- **音频**：`prefetchGroup` 进页、`playWord` + `setPlaybackContext` 领读/点行；`stop()` 离页；无声波动效（C07）
- **跟读**：`listen-bg` / `pause-bg` + 3px 黑线；停顿 `pauseMs + max(0,len-6)*80`（ARBITRATION §C.8）；连读 1–3x
- **释义**：全局显示时点行→仅该行隐藏（§C.18）；全局隐藏时点行揭开
- **撤回**：2.8s toast；`applyListSwipeUndo` 守恒组长度
- **H5 快捷键**：Space / L / ← / X / → / S / Z（`list.vue`）
- **底 CTA** → P07 `initQuizSession` 后进入验收台

## 关键文件

| 路径 | 说明 |
|---|---|
| `src/pages/list/list.vue` | 列表主屏 |
| `src/components/ListScanRow.vue` | 行 UI + 滑动手势 |
| `src/utils/listUi.ts` | 字号、进度文案、停顿公式 |
| `src/state/activeGroup.ts` | `updateActiveGroupWordIds` |

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm test
npm run build:h5   # 或 npm run dev:h5
```

1. 首页「开始本组」→ 列表顶栏本组 N 词、已掌握为真实 pool===1 计数。
2. 五键：连读/停顿/音标/释义变更后刷新页面仍保留（仅 `settingsUpdatedAt` 变）。
3. 左滑掌握：组内仍 N 词；2.8s 内撤回，原词回原下标、补词消失、掌握量回退。
4. 领读：自上而下自动下一词；底色随播音/停顿切换；无波形动画。
5. 右滑星标：秘诀常驻；Pool 1 不降级。
6. ← 首页或切屏：领读停止、音频 stop。

## 验收自检（P06 Prompt）

- [x] 10 词组左滑掌握后仍显示 10 词
- [x] 2.8s 内撤回守恒（`tests/core/session.test.ts` + UI 接线）
- [x] 领读无跳动声波动画
- [x] 星标后秘诀常驻
- [x] 更新 HANDOFF

## 下一手

- **P07**：`pages/quiz/quiz.vue` 实装 4 选 1 两拍验收台

---

# HANDOFF · P07 4 选 1 两拍验收台

## 完成项

- **`src/pages/quiz/quiz.vue`**：对齐 `prototype/v10.html` `#screen-quiz`（3px 进度条、节奏切换、两拍 UI、语义色仅第二拍）
- **计分仅走 core**：`judgeAnswer` / `makeProgressSnapshot` / `applyForgotRollback`；progress 每次变更 `applyProgressChange` + `saveAppStorageRoot`（C14）
- **`src/state/quizSession.ts`**：本组队列、重测/★双次入队、本轮 `promo` / `consolidate` / `starred` 统计
- **`src/utils/quizFeedback.ts`**、`src/utils/wordDisplay.ts`：晋升文案、音节 HTML、字号缩放
- **`src/pages/summary/summary.vue`**：队列耗尽展示战报（`getLastQuizResult`）；「再来一组」待 P08 接 `scheduleGroup`
- **列表入口**：`list.vue` → `initQuizSession` + `navigateTo` quiz
- **极速连刷**：答对 340ms 高亮正确项后下一词（ARBITRATION §C.17）；答错仍第二拍红卡
- **H5 快捷键**：1–4 选项、Space 重播/下一词、Enter 下一词、Z 记错了

## 关键 API（UI → core）

```ts
import { judgeAnswer, makeProgressSnapshot, applyForgotRollback, applyProgressChange } from "@/core";

// 作答前快照（记错了回滚 lastValidHitAt + pool + validHits）
const snap = makeProgressSnapshot(beforeProgress);
const { result, progress } = judgeAnswer({ word, progress, isCorrect, elapsedMs, usedIpaHint, isRetest, isStarred, starredCorrectCountInSession, now, deviceId });
root = applyProgressChange(root, word.id, () => progress, now);

// 记错了
const rolled = applyForgotRollback(current, snap);
```

**星标双次**：队列项 `starPassesRemaining` 初值 2；`starredCorrectCountInSession` 传入 `judgeAnswer`；`requeueInSession` 时队尾追加重测。

**结算交接**：`finishQuizSession(masteredTotal)` → `pages/summary/summary` 读取 `getLastQuizResult()`（`promoCount`、`consolidateCount`、`starredCount`、`masteredTotal`）。

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm test
npm run dev:h5
```

1. 首页开始本组 → 列表 → **开始 4 选 1 验收**。
2. 新词（0/2）快速答对：第二拍文案 **有效命中 1/2**，仍为 Pool 2，不直接掌握。
3. 点 **看音标** 后答对：文案 **提取偏慢**，`validHits` 不增。
4. 晋升后点 **记错了**：红卡翻回；队尾重测；`lastValidHitAt` 回滚（见 `tests/core/quiz.test.ts`）。
5. 右滑 ★ 的词：须连续答对 2 次（首次命中 meta「末尾再验 1 次」+ 队尾重测）。
6. 顶栏切换 **极速连刷**：答对约 0.34s 自动下一题；答错仍出红卡。
7. 跑完队列进入战报页，数据与本轮晋升/巩固一致。

## 验收自检（P07 Prompt）

- [x] 新词快速答对 → 1/2，不立刻已掌握
- [x] 看音标后答对不计有效命中
- [x] 记错了回滚时间戳并排重测
- [x] 星标词答对两次才离开队列
- [x] 更新 HANDOFF

## 缺口 / 下一手

- **P08**：战报样式与原型 `#screen-summary` 像素级对齐；`再来一组` 重新 `scheduleGroup`；`onSummaryReady()` 自动同步挂钩（P09）
- **P06+P07 联调**：列表与验收 progress 同源，无页面内手写 `validHits++`

---

# HANDOFF · P08 结算卡 + 音标课堂

## 完成项

- **`src/pages/summary/summary.vue`**：对齐 `prototype/v10.html` `#screen-summary`；四行战报（C11 巩固数来自 `quizSession.consolidateIds`）；里程碑条仅在本轮跨过 100/200… 时显示 `summaryMilestoneBannerText`（黑底白字）
- **再来一组**：`scheduleGroup(mode:'all')` 重抽（C12）→ `setActiveGroup` → `redirectTo` 列表，不回首页
- **`src/adapters/sync/onSummaryReady.ts`**：空实现；进结算页首次 `onShow` 调用（**P09** 接 WebDAV 自动同步）
- **`src/pages/phonetics/phonetics.vue`** + **`src/data/phonetics.ts`**：48 音标（原型 PHONETICS 拷贝）、表/通关双 Tab、例词 TTS（`playSpokenText`）
- **通关**：2 题全对 → `updateSettings({ phoneticsPassed: true })`；**跳过**（C10）仅回首页，不写通关
- **首页胶囊** → `navigateTo` 音标页；`phoneticsPassed` 仍为 P05 胶囊样式
- **`quizSession`**：新增 `masteredBefore` 供结算里程碑判定；列表进验收时写入

## 关键文件

| 路径 | 说明 |
|---|---|
| `src/data/phonetics.ts` | 48 音标分组 + 2 题通关题库 |
| `src/pages/phonetics/phonetics.vue` | 视图五 |
| `src/pages/summary/summary.vue` | 视图四 |
| `src/adapters/sync/onSummaryReady.ts` | P09 同步挂钩 |

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm test
npm run dev:h5
```

1. 首页 → 本组 → 列表 → 验收 → 战报：四行数据与本轮晋升/巩固/星标一致。
2. 战报 **再来一组 N 词**：N 为当前 `settings.groupSize`（10 或 20），直达列表。
3. 顶栏 **音标课堂** → 48 格音标表齐全；点音标/例词有 TTS。
4. **跳过音标** → 首页胶囊仍为「音标课堂」。
5. **通关检验** 两题全对 → 首页胶囊变「音标已通关」实心黑。
6. 跨越百词节点当轮战报顶栏出现「★ 已突破 N 词里程碑节点！」。

## 验收自检（P08 Prompt）

- [x] 跑完一组能看到四行硬核数据
- [x] 再来一组词数仍为 10 或 20
- [x] 音标表 48 格齐全
- [x] 跳过后首页胶囊仍是「音标课堂」
- [x] 两题通过后变为「音标已通关」
- [x] 更新 HANDOFF

## 下一手

- **P09**：设置抽屉、备份、WebDAV；在 `onSummaryReady()` 内触发自动同步
- **P10**：全链路集成 QA

---

# HANDOFF · P09 设置抽屉 / 备份 / WebDAV

## 完成项

- **`src/components/SettingsDrawer.vue`**：学习设置（停顿、连读、音标、释义，与列表同源 `StorageRoot.settings`）；音标课堂重进 / 重置 `phoneticsPassed`；导出·导入 JSON；WebDAV 表单 + 推拉按钮
- **`src/adapters/sync/`**：`webdav`（MKCOL 201/405、`/minimalist-vocab/progress.json`、Basic Auth）、`conflict`（仅 `progressUpdatedAt` 盲覆盖阻断）、`settlement`（结算后自动同步 / 手动推拉 / 三选冲突）、`backupFile`、`storageSidecar`（`vocab.webdav.creds`、`vocab.sync.lastSyncedRemoteUpdatedAt`、`vocab.progress.snapshot`）
- **`onSummaryReady(root, io)`**：战报页首次 `onShow` 触发自动同步（先 GET，冲突则 ActionSheet，否则静默 PUT ≤2 次重试）
- **单测**：`tests/sync/conflict.test.ts`、`tests/sync/autoSyncBlock.test.ts`；`tests/core/backup.test.ts` 扩充导出/缺字段/无密码

## 侧车键（禁止进 StorageRoot）

| 键 | 用途 |
|---|---|
| `vocab.webdav.creds` | 地址 / 邮箱 / 应用密码 |
| `vocab.sync.lastSyncedRemoteUpdatedAt` | 上次对齐的远端 `progressUpdatedAt` |
| `vocab.progress.snapshot` | 导入或云端覆盖前本地快照 |

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm test
npm run dev:h5
```

### 备份（H5 / App）

1. 首页 ⚙ → **导出备份 JSON** → 文件名 `vocab-backup-YYYYMMDD.json`。
2. 改「领读停顿」后再导出，用编辑器打开 JSON：**无** `appPassword` / webdav 字段，仅有 `settings.pauseMs` 等。
3. **导入**同文件（或 H5 选文件）→ Toast 显示 progress 条数；掌握量恢复。
4. 故意导入缺 `settingsUpdatedAt` 的 JSON → 拒绝并提示。

### WebDAV · 真机（Android App 主推）

1. 坚果云创建第三方应用密码；⚙ 填默认地址 `https://dav.jianguoyun.com/dav/`、邮箱、应用密码（失焦即存侧车键，不进备份）。
2. **立即推送** → 坚果云文件列表出现目录 `minimalist-vocab/progress.json`。
3. 另一设备或改远端 JSON 使 `progressUpdatedAt` 更新且本机也有新 progress → 跑完一组进战报：**不应**静默覆盖，应弹出「用云端 / 用本地 / 取消」。
4. 选手本地覆盖后，远端文件 `progressUpdatedAt` 与本机一致；`lastSynced` 侧车键刷新。
5. **立即拉取**：远端较新时整包替换本地，覆盖前写 `vocab.progress.snapshot`。

### WebDAV · H5（降级预期）

1. `npm run dev:h5` 填凭据点推送 → 应 Toast 提示 CORS/网络失败，引导用备份文件，**不**提示成功。

### 模拟冲突（单测）

```bash
npm test -- tests/sync/autoSyncBlock.test.ts
```

## 验收自检（P09 Prompt）

- [x] 导出可再导入恢复掌握量
- [x] 改停顿后导出无 webdav 密码
- [x] 双端 progress 未对齐时不会自动 PUT（单测 + 战报同步）
- [x] 更新 HANDOFF（含真机 WebDAV 步骤）

## 下一手

- **P10**：五屏 + 备份 + 同步全链路集成 QA

---

# HANDOFF · P10 全链路集成 QA

## 完成项

- **`docs/QA-v1.md`**：11 条用户路径、工程 QA、视觉 QA、与原型差异（仅 ARBITRATION 批准项）
- **`tests/integration/p10-closed-loop.test.ts`**：调度 10 词、稀疏 3 条、左滑守恒、星标双验、备份 roundtrip
- H5 抽检：冷启动 0/100、开始本组 10 词列表、音标跳过、⚙ 全设置项、导出 JSON
- `npm test` 35/35 · `npm run build:h5` 通过

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm test
npm run dev:h5
```

按 `docs/QA-v1.md` 表格逐项勾选；WebDAV 真机见 P09 段。

## 已知缺口（v1 首发前）

- 生产 mp3（P12）、Android 包与真机同步（P11）
- 首页「首包离线音频已就绪」文案与当前 TTS 兜底并存（C07，未改文案）

## 下一手

- **P11**：Android APK 打包与真机验收

---

# HANDOFF · P11 Android 真机与测试 APK

## 完成项

- **`src/manifest.json`**：Android 权限收敛为 `INTERNET` / `ACCESS_NETWORK_STATE` / `VIBRATE`；`minSdkVersion` 21、`targetSdkVersion` 33；`app-plus.safearea` 底栏自适应。
- **`src/pages.json`**：列表页 `app-plus.popGesture: none`（侧滑返回不与左滑掌握冲突）；行内左缘 28px 守卫保留。
- **音频 App**：单例 `InnerAudioContext` + `_doc/audio_cache/`（既有）；**100/100** builtin mp3 已于 P12 补齐 → 末级兜底 **WebView speechSynthesis → Android `TextToSpeech`**（`src/adapters/audio/androidTts.ts`）。
- **列表滑到底**：App 使用 `uni.vibrateShort`。
- **`docs/ANDROID-TEST.md`**：云打包逐步路径、`build:app` 产物说明、冷启动/断网/WebDAV/权限/真机记录表。
- **`npm run build:app`** 通过 · **`npm test`** 35/35。

## 内置音频（P12 已补齐）

| 项 | 数量 |
|---|---|
| `static/audio/builtin/*.mp3` | **100 / 100**（约 299 KB） |
| 断网可学 | 词库 + **builtin 美音**；TTS 仅末级 |

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm test
npm run build:app
```

真机 / 模拟器按 **`docs/ANDROID-TEST.md`**：闭环五屏、飞行模式抽检 5 词播音、坚果云 WebDAV 推/拉、杀进程后进度仍在。

### 测试 APK

本环境无法云打包。请 HBuilderX：**导入工程根目录**（非仅 `dist`）→ 填 `appid` → **发行 → 原生 App-云打包 → Android** → 安装 `.apk`。详见 `docs/ANDROID-TEST.md` §1。

## 验收自检（P11 Prompt）

- [ ] 真机或模拟器：首页 → 列表 → 验收 → 结算（需手工按 ANDROID-TEST 记录）
- [x] 断网可学 100 词包（词库离线 + builtin mp3；TTS 末级）
- [x] 有 APK 操作单（`docs/ANDROID-TEST.md`，`build:app` 产物完整）
- [x] 更新 HANDOFF

## 下一手

- **P13**：CET 全量词库与 CDN 音频（v1 首发后）

---

# HANDOFF · P12 100 词音频产线

## 完成项

- **`pipeline/audio/`**：Kokoro-82M（Apache-2.0，ONNX 运行时）→ ffmpeg **24 kbps / 22.05 kHz / mono** → `static/audio/builtin/{wordId}_{hash6}.mp3`
- **回写** `static/data/pack_challenge_100.json`：`audioFile` + `audioHash`（100/100）
- **`pipeline/audio/README.md`** · **`SPOT_CHECK.md`**（10 词抽检）· **`verify_builtin.py`** · `npm run synth:audio` / `verify:audio`
- 总体积约 **299 KB**（低于 SPEC 350–500 KB 上限，可接受）
- **`npm test`** 35/35（deck 用例含 `audioFile` 断言）

## 产线一条命令

```bash
cd /Users/san/minimalist-vocab
npm run synth:audio          # 全量（首次会下载 .models/，不进 git）
npm run verify:audio
npm run validate:pack
npm test
```

失败重试：`python pipeline/audio/synth_challenge_100.py --only c100_XXXX`（venv 见 README）。

## 当前播放策略

| 层级 | challenge_100 |
|---|---|
| 首选 | `static/audio/builtin/`（H5：`/static/audio/builtin/…`） |
| 末级 | 系统 TTS（builtin 不可达时） |

列表领读 / 点播：**默认 mp3**，断网 H5 可播 builtin（`npm run dev:h5` 或 `build:h5` 后 `postbuild:h5` 会把 `static/audio` 拷入 `dist`；离线抽查 5 词：government / against / continue / community / experience）。

## 抽检听感

见 `pipeline/audio/SPOT_CHECK.md`。已知风险：**lead**（c100_0029）同形异义，方案 A 未区分名词/动词重音；其余 9 词无明显错读。

## 验收自检（P12 Prompt）

- [x] 100 个 mp3 齐全且命名含 hash6
- [x] 脚本可重跑（`.build_state.json` 断点 + `--force`）
- [x] P04 链 builtin 优先（pack 已带 `audioFile`）
- [x] 更新 HANDOFF

## 下一手

- **P13**：CET 全量 pack + CDN 音频（依赖本产线复用）

---

# HANDOFF · P13 CET 全量词库管线

## 完成项

- **`pipeline/pack_lib.py`**：ECDICT + CMUdict + pyphen 五步合一（释义解析、音节/重音、threshold、干扰项池、默认秘诀）
- **`pipeline/build_cet_packs.py`** → `static/data/pack_cet4_core.json`（**3837** 词）· `pack_cet6_core.json`（**1952** 词，四级去重增量）
- **`pipeline/cet_manual_enrichments.json`**：11 条 ECDICT 难解析人工兜底
- **`pipeline/enrichments/batches/`**：可选大模型 100 词/批模板（`--export-batches`）；释义已用 ECDICT，秘诀仍为规则模板，批次供后续润色
- **`pipeline/validate_pack.py`**：支持 `challenge_100` / `cet4_core` / `cet6_core` 三套 id 规则
- **`pipeline/spot_check_pack.py`** + **`docs/spot-check-cet4_core.json`**：5% 抽检（192 词），**关键不合格 2/192（1.0%）**；`mnemonic_rule_only` 192 条为待 enrichments，不计入 <2% 门槛
- **音频**：`synth_challenge_100.py` 泛化为任意 pack + 分状态断点 + `--cdn-base` 写 `audioUrl`；目录规划见 **`pipeline/dist/audio/README.md`**（`npm run synth:cet4` / `synth:cet6`，全量合成可后台分批）
- **App**：`loadDeck.ts` — `cet4_core` **`available: true`**；`cet6_core` pack 已生成但 **`available: false`**（待秘诀/音频补全后再开）；初始 `StorageRoot.progress` 仍稀疏

## 词表规模（ECDICT 2026-01 快照）

| 词书 | 词条数 | 排序 |
|---|---|---|
| CET-4 核心 | 3837 | `cet4` 标签单 token，BNC 升序 |
| CET-6 增量 | 1952 | `cet6` 且不在 CET-4 集合 |

## 如何验证

```bash
cd /Users/san/minimalist-vocab
npm run build:cet
npm run validate:cet4
npm run validate:cet6
npm run spot:check:cet4
npm test
npm run dev:h5   # 首页切换 CET-4 → 开始本组；播放走 TTS 直至 CDN/builtin 合成
```

## 已知缺口

- CET 全量 **CDN mp3** 未在本机跑完（脚本与断点已就绪；上传 CDN 后 `synth:cet4 -- --cdn-base https://…`）
- **秘诀文案** 为规则模板；高质量秘诀需按 `pipeline/enrichments/README.md` 填批后重跑 `build:cet`
- **CET-6** 选择器仍「即将推出」（`available: false`）

## 验收自检（P13 Prompt）

- [x] 校验器对已生成 pack 通过
- [x] 切换 CET-4 后能开组学习（词库 + 调度；音频 TTS 兜底）
- [x] progress 仍稀疏
- [x] 更新 HANDOFF 与抽检记录

## 下一手

- 后台分批 `npm run synth:cet4` / 上传 CDN · 填 enrichments 后开 **CET-6**

---

# HANDOFF · P13b 大纲全量词源升级（KyleBing + 三包并存）

## 完成项

- **新词源**：拉取 `KyleBing/english-vocabulary`（BSD-3-Clause，源自 `kajweb/dict`）至 `pipeline/raw/kylebing_cet4.jsonl` / `kylebing_cet6.jsonl`，来源与许可已记入 `pipeline/raw/SOURCES.md`。
- **三套正式大纲词书**（按 ECDICT BNC 词频升序，CMUdict + pyphen 音节重音）：
  - `static/data/pack_cet4_core.json`：**4539** 词（CET-4 大纲全量，id `c4_XXXX`）
  - `static/data/pack_cet6_core.json`：**2117** 词（CET-6 纯增量，四级去重，id `c6_XXXX`）
  - `static/data/pack_cet6_full.json`：**3990** 词（CET-6 完整大纲，含与四级重合 1873 词，id `c6f_XXXX`）
- **释义与干扰项改进**（`pipeline/pack_lib.py`）：
  - 清洗 `（…）`/`(...)`/`...` 后取核心义，避免截断半截括号。
  - 干扰项改为同词性 + 过滤残缺/同前缀重复 + 字数相近 + 固定种子随机。
- **enrichments 批次闭环**（`pipeline/build_cet_packs.py`）：自动生成 `cet4_core` / `cet6_core` / `cet6_full` 三套 100 词模板，重跑 `npm run build:cet` 自动合并非空覆盖。
- **按需加载与文案修正**：
  - `src/adapters/deck/loadDeck.ts` 改为 `listDecks()` 轻元数据 + `loadDeck()` 动态 `import()`，不再把数 MB 词库全打进主包；四套词书均 `available: true`。
  - `src/pages/index/index.vue` 副文案改为动态：仅 `challenge_100` 显示「首包离线音频已就绪」，大纲词书显示「大纲词库已就绪 · 系统发音兜底」。
- **文档回刷**：同步修正 `docs/HANDOFF.md`（P11 音频旧描述）与 `docs/QA-v1.md` 遗留项。
---

# HANDOFF · P13c 四级拆分为「高频核心词 + 完整大纲」

## 完成项

- **词书拆分**（原 `cet4_core` 实为 KyleBing 四级大纲全量 4539，名不副实）：
  - `static/data/pack_cet4_core.json` → **2000** 词（CET-4 高频核心词：大纲按 ECDICT BNC 升序取前 2000，id `c4_0001`–`c4_2000` 与旧包前 2000 完全一致，已学进度不丢）
  - `static/data/pack_cet4_full.json` → **4539** 词（CET-4 完整大纲，id `c4f_0001`–`c4f_4539`，核心词为其精确前缀）
- **构建**：`pipeline/build_cet_packs.py` 新增 `--cet4-full`，`CET4_CORE_LIMIT = 2000`；`cet4_full` 自动合并 `enrichments/batches/cet4_core/`（四级共用一套批次：01–20 对应 1–2000，21–46 仅完整大纲使用）。
- **校验/音频**：`validate_pack.py` 增 `cet4_full` schema（`c4f_XXXX`）；`package.json` 增 `validate:cet4-full` / `spot:check:cet4-full` / `synth:cet4-full`。
- **App**：`loadDeck.ts` 五项（`cet4_core` 2000 → `cet4_full` 4539 → `cet6_core` → `cet6_full`），新增 `packs/cet4_full.ts`；`index.vue` 选择器文案「四级完整大纲」；`constants.ts` 白名单加 `cet4_full`。
- **抽检**：`docs/spot-check-cet4_full.json`（227 词，critical 0/227）。
- **测试**：`tests/deck/loadDeck.test.ts` 更新为五项 + `c4f_` 前缀；`npm test` 86 passed（`tests/utils/phoneticsAudio.test.ts` 因缺 `src/data/phoneticsAudio` 仍为既有失败，与本次无关）。

## 如何验证

```bash
python3 pipeline/build_cet_packs.py --all
npm run validate:cet4 && npm run validate:cet4-full && npm run validate:cet6 && npm run validate:cet6-full
npm test
npm run dev:h5   # 选择器出现「四级完整大纲」，切换后词数 4539，与四级核心词重合词触发跨词书同步
```

---

# HANDOFF · Stage 3 真人原声增强包 + 全量双轨音频 + Releases / R2 离线分发

## 完成项

### 1. 真人原声清洗管线（`pipeline/audio/`，仅标准库 + ffmpeg）
- **`human_sources.py`**：Wikimedia Commons / Lingua Libre 检索与断点缓存
  - 口音带标签来源优先：`En-us-<word>.ogg`（美）/ `En-uk-<word>.ogg`、`En-gb-<word>.ogg`（英）→ Lingua Libre 英音方言 `LL-Q7979-*` → 通用英语 `LL-Q1860 (eng)-*`（仅限 `human_speakers.json` 人工试听标注过口音的录音者）。
  - 文件名精确匹配单词 + 大小写精确优先（避免字母 `A` 误配冠词 `a`）；CC 协议白名单过滤并抽取 `speaker / sourceFile / sourceUrl / license / licenseUrl`。
  - 网路请求指数退避重试；搜索缓存 `pipeline/.cache/human_search.json`、原始音频缓存 `pipeline/.cache/raw_human/{us,uk}/`（均已在 `.gitignore`）。
- **`ffmpeg_qc.py`**：四道硬性质检
  1. 原始采样率 ≥16kHz；裁静音后有效时长 0.25s~2.5s；削波（满幅占比 >1% 或连续满幅 ≥8 采样点）淘汰；
  2. `silenceremove` 裁首尾静音，前后各留 30ms 余量；
  3. `loudnorm` I=-16 LUFS / TP=-1.5 dBTP / LRA=11 LU（两遍法 + 编码后复测闭环；短音节前后补 1s 静音解决 <0.4s 积分为 -inf 的问题；TP 卡死时温和压缩后再走 loudnorm；±1 LU 容差，TP 受限 ≤2 LU 标注 `tpLimited`，否则淘汰）；
  4. MP3 / 24kbps / 22.05kHz / 单声道 → `human/{accent}/{wordId}_{hash6}.mp3` + `attribution.json`。
- **`clean_human.py`**：可断点续传 CLI（`--limit/--only/--accents/--force/--refresh-search/--dry-run`），产物写 `dist/releases/human/`（gitignored）。

### 2. 全量双轨打包与清单（`pipeline/audio/package_releases.py`）
- 复用 `synth_challenge_100.py` 全量合成 Kokoro（自动使用 `pipeline/audio/.venv/bin/python`，按输出目录独立断点，`--no-pack-write` 不污染词包 JSON）。
- 默认发布词包 `cet4_full`（4539）+ `cet6_inc`（2117）= **6,656 去重词**；按 `词包 × 口音 × 轨道(kokoro|human)` 输出到 `dist/releases/audio_{pack}_{accent}_{track}.zip`（确定性条目顺序 + 固定时间戳，重跑 sha256 不变；同词不同 wordId 的真人录音自动别名复用）。
- 生成 `dist/releases/audio_manifest.json`：`packs[]`（`packId / accent / track / wordCount / fileCount / expectedWordCount / complete / byteSize / sha256 / url / license`）+ `humanAttribution[accent][wordId]`（CC BY-SA 署名索引）+ `humanAttributionBasePath`；`url` 为相对清单基地址的路径，可直接放 GitHub Releases 资产、R2 或任意静态托管。

### 3. 前端双轨音源与降级路由
- `src/utils/audioMode.ts` + `StorageRoot.settings`：新增 `audioMode: "unified" | "human_first"`（默认 `unified`）与 `audioBaseUrl`（自定义镜像基地址）。
- `src/adapters/audio/audioCacheKeys.ts`：双轨隔离缓存 Key `us:human:{wordId}` / `us:kokoro:{wordId}`（`packCacheKey` = `{packId}:{accent}:{track}`）。
- `src/adapters/audio/cache.ts`：新增 Cache API v2 双轨读写（`getCachedAudioUrl / putCachedAudioBlob / deleteCachedAudio / cacheRemoteAudio`），保留旧 `accentCacheKey` 接口兼容。
- `src/adapters/audio/fallback.ts`：`unified` 保持四级链；`human_first` 走 **真人缓存 → 真人 CDN → Kokoro 缓存 → 首包内置 → Kokoro CDN → 系统 TTS** 级联，无真人录音自动无缝回退；CDN 播放成功后「边学边缓」写入对应轨道缓存。
- `src/adapters/audio/playbackState.ts` + `src/components/audio/HumanVoiceBadge.vue`：实际播放真人录音时，列表行展示极简「真人」微标，点按展开 录音者 / Wikimedia Commons 来源 / 协议 气泡。
- `src/components/SettingsDrawer.vue`：新增「音源模式」分段切换（极简统一音色（推荐）/ 真人原声优先）。

### 4. 离线语音包下载与缓存管理
- `src/adapters/audio/audioManifest.ts`：清单解析/状态（`missing / invalid / ready`）、包与署名查询、URL 拼接、模块级生效清单。
- `src/adapters/audio/offlineManager.ts`：清单拉取（8s 超时、失败静默）、`installPack`（fetch 流式进度 0-50% → sha256 校验 → fflate 解压 50-95% → 写 Cache Storage → 落 IndexedDB 元数据）、取消（中止 + 回滚已写条目）、失败重试（fetch 层 2 次退避）、`removePack` 逐条清理。
- `src/adapters/audio/offlineMeta.ts`（IndexedDB + 内存兜底）、`offlineTransfer.ts`（进度/取消/重试/超时 + SHA-256）、`zipExtract.ts`（`fflate` 流式解压，零原生依赖；新增依赖 `fflate@^0.8.2`）。
- `src/components/audio/OfflineAudioPanel.vue` + `OfflinePackRow.vue`：设置页「离线语音包」面板（镜像地址配置、清单状态、`美音统一包 · 7.1 MB` 式条目、下载/取消/重试/删除缓存、实时进度、部分包标注「部分收录」）。
- `src/App.vue`：启动时 `preloadAudioManifest()` 预热清单（失败静默）。未配置地址 / 清单未部署 / 离线包未下载时，自动回退内置音频与系统 TTS，全程无报错。

## 验证结果（本轮实测）

- **检测平台**：macOS，ffmpeg 9.1，Python 3.13（管线仅标准库，无需 venv）。
- **20 词真人抽检**（`python3 pipeline/audio/clean_human.py --limit 20 --out dist/releases`，cet4_core 前 20 高频词 × 美/英双口音 = 40 jobs）：
  - 通过 **14**（美音 11 / 英音 3），淘汰 **9**（多为 `be / of / have / but` 等极短爆破/高峰值因数词：`loudness_out_of_range`，真峰值受限无法在不失真的前提下达到 -16 LUFS，按硬门槛淘汰），无来源 **17**（英音 `En-uk-*` 覆盖稀缺 + 少量非开源命名）。
  - 通过样本：单文件 **1.52~4.12 KB，均值 1.93 KB**（≤ 4 KB/词目标；短功能词偏小）；成品响度 **-17.7 ~ -16.3 LUFS，均值 -16.87 LUFS**；真峰值全部 ≤ -0.9 dBTP；有效时长 364~1238 ms。
  - 署名元数据：`dist/releases/human/attribution.json`（`us` 11 条 / `uk` 3 条，含 speaker / sourceFile / sourceUrl / license / licenseUrl）。
- **打包联调**（`python3 pipeline/audio/package_releases.py --packs cet4_full --limit-words 20 --out dist/releases`，验证用 20 词子集）：
  - 生成 4 个 zip（`audio_cet4_full_{us,uk}_{kokoro,human}.zip`）+ `audio_manifest.json`；`sha256` 与包体逐一复算一致；`--skip-kokoro-synth` 重打包 sha256 完全一致（确定性构建）。
  - 美音 kokoro 20/20、美音 human 11/20、英音 kokoro 20/20、英音 human 3/20；`humanAttribution` 与 human zip 条目一一对应。
- **类型/构建/单测**：`npx vue-tsc --noEmit` 0 错；`npm run build:h5` 成功；`npm test` **37 files / 125 tests 全绿**，新增：
  - `tests/audio/fallback.test.ts`（13 例：unified 四级链、`human_first` 双轨级联、缓存 Key 隔离、英音不串用美音真人轨、清单为空回退 TTS、预取轨道选择）
  - `tests/audio/audioCacheKeys.test.ts`（Key 隔离与解析）
  - `tests/audio/audioManifest.test.ts`（清单状态解析 / 非法过滤 / URL 拼接 / 生效清单）
  - `tests/audio/offlineManager.test.ts`（清单 404/非法/有效、安装全流程、sha 不符回滚、删除缓存）
  - `tests/audio/zipExtract.test.ts`（fflate 流式解压 store/deflate 两种模式、过滤与进度）
  - `tests/utils/audioOfflineUi.test.ts`（包标题 `美音统一包 · 7.1 MB`、分组排序、已离线/需更新）
  - 顺带修正并发词书改造后过时的 `tests/deck/loadDeck.test.ts`（五项词书 + 词目 ID 断言）。

## 全量构建（未在本轮跑完，脚本已联调）

```bash
# 1) 真人清洗（可中断续跑；先跑 cet4_core 1800 词，约 1~2 小时，建议后台）
python3 pipeline/audio/clean_human.py --pack static/data/pack_cet4_core.json --pack static/data/pack_cet6_inc.json --out dist/releases

# 2) 全量 Kokoro 双口音 + 打包 + 清单（6,656 词 × 2 口音；本机实测约 0.3s/词，预计约 65 分钟）
python3 pipeline/audio/package_releases.py --packs cet4_full,cet6_inc --out dist/releases

# 3) 清掉联调用的 20 词子集产物后重跑，即可得到完整 ~48MB 双轨离线包
```

上传与前端基地址配置见 `pipeline/audio/README.md` Stage 3 章节（R2 / GitHub Releases 两种方式）。

## 已知边界 / 下一手

- **全量 48MB 离线包未在本轮生成**：仅完成 20 词联调闭环（结构与校验已验证），全量命令与断点续跑已就绪。
- **英音真人覆盖天然稀缺**：Commons 上 `En-uk-*` 单词语音远少于美音；Lingua Libre 通用英语录音无口音元数据，宁缺毋滥不混标。可后续人工试听补充 `pipeline/audio/human_speakers.json` 扩大可用录音者池。
- **灰名单短词**：`be / of / have / but / by / from / as` 等高峰值因数短词被响度硬门槛拒绝，属预期行为（回退 Kokoro 统一音色）。
- **离线包安装环境**：依赖 Cache Storage；老内核 App 会提示「当前设备暂不支持离线语音包安装」，不影响在线播放/TTS。
- **并发提醒**：本轮期间词书改造（`cet4_core` 1800 / `cet4_full` / `cet6_inc` / `cet6_full`，词目 ID 统一为规范化单词）由另一条工作线同步进行，Stage 3 脚本已按最终词包自适应发现（`pack_*.json` 自动发现，默认发布 `cet4_full + cet6_inc`）。

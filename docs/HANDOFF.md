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
- `src/components/audio/OfflineAudioPanel.vue` + `OfflinePackRow.vue`：设置页「离线语音包」面板（清单状态、`美音统一包 · 7.1 MB` 式条目、下载/取消/重试/删除缓存、实时进度、部分包标注「部分收录」）。镜像地址输入框已降级为面板底部的「可选增强包镜像地址（高级）」，仅用于真人增强包等可选下载。
- **四六级美/英音统一包均已内置首包（2027-01-02）**：`dist/releases/kokoro/{cet4_full,cet6_inc}/{us,uk}/*.mp3`（各 6,656 词，美音约 22MB + 英音约 19MB）已分别拷入 `static/audio/builtin/us/` 与 `static/audio/builtin/uk/`，播放链路 `builtinReachable` 直接命中，无需下载、无需配置镜像。`audioManifest.ts` 的 `isBuiltinOfflinePack` 将 `cet4_full` / `cet6_inc` 的 us/uk kokoro 四个包标为内置，面板行显示「已内置」标签且不渲染下载/删除按钮；可选下载的仅剩真人增强包（human）。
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

---

# HANDOFF · P14 challenge_100 释义与干扰项冲突修复

## 问题

- 用户实测：`probably`（大概；或许）的干扰项出现 `也许；大概`（= perhaps 的释义），两选项同义无法作答。
- 根因：challenge_100 干扰项由 `pack_lib._pick_distractors` 生成，旧规则仅排除「与正解完全相同」与「首个释义前 2 字相同」；`也许` 在首位逃过检查。全包审计共 **9 处冲突**（probably/perhaps、sort/type 种类~类型、main/part 部分、industry 同题双干扰项 活动；行动 vs 行动；活动、happen 释义重复「发生；发生」等）。

## 修复

- **`pipeline/pack_lib.py`**：新增 `conflict_reason` / `options_conflict` / `SYNONYM_GROUPS`（子串包含、2 字 bigram 重叠（函数字 bigram 豁免，如「…上的/…用的」）、释义 token 精确重叠、同义词组黑名单）；`_pick_distractors` 重写：正解与每个干扰项、**3 个干扰项彼此之间**均要求互不冲突，不足时显式报错。
- **`pipeline/challenge_100_enrichments.json`** 释义修正 7 词：`probably 大概；很可能`、`perhaps 也许；可能`、`happen 发生；碰巧`、`figure 数字；人物`、`offer 出价；提议`、`activity 活动；活跃`、`lead 领导；引领`（IPA 双口音修正 `/liːd/`，顺带解决 P12 已知 lead n/v 同形异义风险；音频为裸词 TTS，按动词读音处理）。
- **`pipeline/audit_distractors.py`** + `npm run audit:pack`：选项冲突审计工具（重复选项 / 词性错配 / 释义内重复 token / bigram / token / 同义词组 / 跨词同释义），可审计任意 pack。
- **重建** `static/data/pack_challenge_100.json`：7 词释义更新、81 词干扰项重选、lead 音标更新；**100 词音频字段全部原样保留**。

## 验证

```bash
npm run audit:pack     # OK，0 冲突
npm run validate:pack  # 5 包 OK
npm test               # 40 files / 136 tests 全绿
```

## 已知后续（范围外）

- CET 四包存在**既有**问题（本轮审计暴露，未修）：拼写变体词共享同一释义（vigour/vigor、sulfur/sulphur、esthetic/aesthetic 等）、`十二月` 干扰项出现 `一月`（substring 误判类）、`quart` 干扰项 `二轮运货马车` vs `四轮运货马车`、cet6_full 存在 `（释义待补）` 占位释义。可用 `python3 pipeline/audit_distractors.py static/data/pack_cet6_full.json` 等逐包排查后走 CET 线修复。

---

# HANDOFF · P0-01 清理 CET 词义与选项

## 行为变化

- **释义解析**：`meaning_lib` 支持 `interj.` 等长词性标签；允许单字常用义；过滤 KB 夹杂英文碎片（如 `在里ad进`）；构建时无可用义项即中止，不再写入 `（释义待补）`。
- **人工修订**：`pipeline/enrichments/meaning_overrides.json`（it/a/i/be 等）。
- **干扰项**：`distractor_lib` 通用回退选项须过 `gloss_conflicts`，避免 `art. 一个` 与正解重叠。
- **四包 JSON 已重建**：词数仍为 core **1800** / full **4539** / inc **2117** / cet6 full **6656**；占位正解 **0**（修复前 cet4_full/cet6_full 各 **7** 词占位，cet4_core **2**）。

## 关键文件

`pipeline/meaning_lib.py`、`pipeline/build_packs.py`、`pipeline/distractor_lib.py`、`pipeline/validate_pack.py`、`pipeline/enrichments/meaning_overrides.json`、`static/data/pack_cet4_*.json`、`static/data/pack_cet6_*.json`、`pipeline/tests/test_pipeline.py`、`tests/deck/packQuality.test.ts`

## 验证

```bash
npm run test:py && npm run validate:pack && npm run audit:pack
npm test && npm run type-check
python3 pipeline/audit_distractors.py static/data/pack_cet4_full.json  # 见下
```

- `validate:pack` / `audit:pack`（challenge_100）：**OK**
- `audit_distractors` 跨词条同释义告警（非同题冲突，可解释）：cet4_core **41**、cet4_full **139**、cet6_inc **19**、cet6_full **208**（主要为 big/large、photo/photograph 等别名义项相同）

## 未验证

- H5 列表/题面对 and、hello、it 等抽检展示（建议下一手随手点 3 词）

## 下一步

- **P0-02** WebDAV 同步安全

---

# HANDOFF · P0-02 WebDAV 同步方向安全

## 行为变化

- **`classifySyncDirection`**（`noop` / `push_only` / `pull_only` / `conflict`）：自动与手动推拉共用；仅本地变更才静默 PUT；仅远端更新或双端变更走冲突 UI，**禁止**用旧本地覆盖较新远端（对齐 100 / 本地 100 / 远端 200 → **零 PUT**）。
- **上传成功**：只更新 sidecar 同步元数据；结算页 **`pushed` 不再 `saveAppStorageRoot`**；推送前 `refreshLocal()` 读本机最新进度，避免回写结算快照。
- **设置**：`mergeSettingsForPush` 推送时若本机 `settingsUpdatedAt` 更新则带上较新设置，避免旧设置随包覆盖。
- **ETag**：GET 缓存 `vocab.sync.remoteEtag`，PUT 带 `If-Match`；**412** 不重试并进入冲突比较。

## 关键文件

`src/adapters/sync/conflict.ts`、`service.ts`、`settlement.ts`、`webdav.ts`、`storageSidecar.ts`、`types.ts`、`tests/sync/syncDirection.test.ts`、`tests/sync/autoSyncBlock.test.ts`

## 验证

```bash
npm test -- tests/sync
npm test && npm run type-check
```

**144** tests 全绿（含 6 条同步方向/412/延迟 PUT 用例）。

## 未验证

- 真机 WebDAV + 坚果云 ETag 行为（H5 CORS 仍受既有约束）
- 无条件写的服务端竞态（README 已说明剩余风险）

## 下一步

- **P0-03** 回忆遮罩锁死

---

# HANDOFF · P0-03 回忆模式交互锁

## 行为变化

- **判题锁**（`judgmentLocked`）与 **回忆遮罩**（`directOptionPickBlocked`）分离：遮罩未揭开时仍可点「有点模糊 / 不认识」。
- **设置关闭回忆**时未答题立即 `optionsRevealed=true`；顶栏/节奏 sheet 切换盲听共用 `applyBlindListenForCurrentQuestion`，不再抹掉已掀开的拼写提示历史。
- **数字键 1–4**：回忆遮罩下仅 **R / 点遮罩** 揭开，首按数字只揭开不提交。

## 关键文件

`src/utils/quizRecallGate.ts`、`src/pages/quiz/quiz.vue`、`tests/utils/quizRecallGate.test.ts`

## 验证

```bash
npm test -- tests/utils/quizRecallGate.test.ts
npm test && npm run type-check
```

## 未验证

- H5 手点：回忆开 → 模糊/放弃 → 关回忆 → 直接选答（建议下一手点检）

## 下一步

- **P0-04** 快捷键作用域

---

# HANDOFF · P0-04 H5 快捷键作用域

## 行为变化

- **列表**：`onShow` 绑定 / `onHide`+`onUnload` 解绑；`navigateTo` 验收后列表快捷键不再生效（修复首题按 X 后台标掌握）。
- **验收**：同样 show/hide 绑定；节奏 sheet 打开、输入框 IME 组合时忽略快捷键。
- 共用 `src/utils/h5PageKeyboard.ts`（`shouldIgnorePageShortcut`、bind/unbind）。

## 关键文件

`src/pages/list/list.vue`、`src/pages/quiz/quiz.vue`、`src/utils/h5PageKeyboard.ts`、`tests/utils/h5PageKeyboard.test.ts`

## 验证

```bash
npm test && npm run type-check
```

## 未验证

- H5 多轮：列表 → 验收 → 战报 → 下一组 → 返回，逐项快捷键（README P0 串联检查）

## 下一步

- 进入 **P1** 前建议先跑 P0 串联 H5 手测；**P1-10** 接 P0-02。

---

# HANDOFF · P1-10 备份校验与安全恢复

## 行为变化

- **`src/core/importStorage.ts`**：解析与完整校验（空条目、重复 ID、池/命中组合、设置枚举）；导入保留本机 `deviceId`，较新的本地 `settings` 不被旧备份覆盖。
- **`previewStorageImport` / `previewBackupFromJson`**：确认前展示条数/掌握量/词书；`importBackupFromJson` 写前校验快照，失败中止；lemma 迁移与 P0 同步规则一致。
- **设置抽屉**：导入前 `showModal` 确认。

## 关键文件

`src/core/{backup,importStorage}.ts`、`src/adapters/sync/{backupFile,storageSidecar,service,settlement}.ts`、`src/components/SettingsDrawer.vue`、`tests/core/importStorage.test.ts`

## 验证

```bash
npm test -- tests/core/importStorage.test.ts tests/core/backup.test.ts tests/sync
npm test && npm run type-check
```

**160** tests 全绿（含 7 条导入校验用例）。

## 未验证

- H5 手工导入取消/确认弹窗；真机存储空间不足路径

## 下一步

- **P1-11**

---

# HANDOFF · P1-11 进度索引与调度性能

## 行为变化

- **`src/core/progressIndex.ts`**：`wordId→WordProgress` 只读 Map；调度与词库浏览单次构建，分类每词 O(1)。
- **`scheduler.ts`** 单次 `buildProgressIndex`，输出与优化前一致（回归测试锁定）。

## 基准（本机 vitest，`pack_cet6_full` 6656 词，2026-01-02）

| 场景 | 调度中位数 |
|---|---|
| 全掌握 6656 条 | ~7 ms |
| 混合 1000 条 | ~2.4 ms |

## 验证

```bash
npm test -- tests/core/schedulerPerf.test.ts tests/core/scheduler.test.ts
```

## 下一步

- **P1-04**

---

# HANDOFF · P1-04 轮换抽词与到期优先

## 行为变化

- **`lastPracticedAt`**：作答写入；Pool1 轮换按 `lastPracticedAt ?? lastValidHitAt`。
- **词书序决胜**：候选按 pack 原序，不再 `localeCompare` 重排字母 ID。
- **待加强专项**：先抽到期待加强，冷却词仅补缺；`practiceOnlyCooldown` 标记。
- **防整组重复**：`rotateExcludeWordIds`（`activeGroup` 记住上一组）在候选充足时轮换。

## 验证

```bash
npm test -- tests/core/scheduler.test.ts
```

## 下一步

- **P1-05**

---

# HANDOFF · P1-05 冷却到期刷新

## 行为变化

- 首页 `scheduleNowMs`：`onShow` 刷新 + 每分钟 tick；预览/开组共用，无需改组量触发重算。
- 候补计数仍用 `readyCounts`（可计次待加强 + 池1/3），冷却单独展示。

## 未验证

- 伪时钟 29:59→30:00 H5 手测；后台回前台

## 下一步

- **P1-08**

---

# HANDOFF · P1-08 专练范围

## 行为变化

- **`PracticeScope`**（含 `consumedIds`）：浏览开组冻结候选顺序。
- **补词**：专练时按候选序补下一词；`pickReplenishWord` 的 exclude 改为移除后的组（修复满组补不进）。
- **战报**：`practiceScope` 写入 `QuizSessionStats`；下一组走 `nextPracticeBatch`；按钮 **「继续星标 N 词 →」**；耗尽显示「切回推荐配比」。

## 关键文件

`src/utils/practiceScope.ts`、`src/pages/{browse,list,summary}/`、`src/core/session.ts`、`tests/utils/practiceScope.test.ts`、`tests/integration/practiceScopeList.test.ts`

## 验证

```bash
npm test -- tests/utils/practiceScope.test.ts tests/integration/practiceScopeList.test.ts
npm test && npm run type-check
```

## H5 手测（12 星标分批）

1. 浏览 → ★ 星标筛选 → 开组 10 词 → 列表左滑掌握 1 词并 2.8s 内撤回 → 再左滑掌握不撤回。
2. 跑完验收进战报 → 主按钮应为 **「继续星标 2 词 →」**（或 1 词，若补词消耗候选）。
3. 再开一组应为候选中余下词条，无推荐池外来词。

## 下一步

- **P2**（未自动进入）

---

# HANDOFF · P1-02 复测去重与星标次数

## 行为变化

- **`enqueueIdempotentRetest`**：同词至多一个未来待测项；`consumeStarPassAfterCorrect` 星标双次。
- **「还不稳」**（答错态）：仅入队复测，不再隐式 `resetProgressToFresh`。

## 验证

```bash
npm test -- tests/state/quizSessionRetest.test.ts
```

## 下一步

- **P1-03**

---

# HANDOFF · P1-03 重练与清零分离

## 行为变化

- 答错后「还不稳 · 重测」改为安排复测，不改动 1/2、2/2 进度；硬清零保留在补测/明确退回入口（`resetProgressToFresh` / 浏览「重学」）。
- 「记错了」仍回滚快照并入队。

## 未验证

- 2/2 点还不稳后退出仍为 2/2（H5）；战报末词补测中途退出

## 下一步

- **P1-07**

---

# HANDOFF · P1-07 公平计时

## 行为变化

- **`src/utils/quizAnswerClock.ts`**：可暂停计时、`elapsedAnswerMs`；回忆模式仅计揭开选项后耗时；盲听在首次 `replayAudio` 起钟。
- **`quiz.vue`**：替代裸 `Date.now()-startTs`；节奏 sheet / `onHide` 暂停并取消 auto-next；极速 340ms 绑定 `beatToken` 防迟到回调。

## 关键文件

`src/utils/quizAnswerClock.ts`、`src/pages/quiz/quiz.vue`、`tests/utils/quizAnswerClock.test.ts`

## 验证

```bash
npm test -- tests/utils/quizAnswerClock.test.ts tests/composables/useFeedbackAutoNext.test.ts
npm test && npm run type-check
```

## 未验证

- App 真机起播事件与 H5 TTS 起播延迟（盲听按首次播音请求起钟，属降级策略）
- 音频彻底失败时「重试 / 改看拼写」专用 UI（仍可用既有盲听掀拼写）

## H5 手测建议

1. 逐词模式答对 → 打开节奏 sheet 10s → 关闭后倒计时继续。
2. 切后台再回 → 不应重复自动跳题。
3. 回忆开 → 先思考再揭选项 → 秒点应对慢答。

---

# HANDOFF · P1-01 作答反馈

## 行为变化

- **选项语义**：`reveal-correct` 映射为 `reveal`（虚线「正确答案」），与用户选对的 `correct`（「你的选择 · 正确」）分离；`showsHitSuccessCopy` 约束答错/揭示态不出现命中文案。
- **`buildWordStageFeedbackLine`**：单词区一行短反馈（快/慢/提示/冷却/复测/答错）。
- 列表/宫格共用 `optionStateCaption`。

## 验证

```bash
npm test -- tests/utils/quizOptionVisual.test.ts tests/utils/quizOptionLayout.test.ts tests/utils/quizFeedback.stage.test.ts
```

## H5 手测建议

1. 故意选错：仅「你的选择」行红、「正确答案」虚线，顶栏短反馈含「答错」，无「已命中」。
2. 不认识/看提示：反馈「已用提示 · 本次不计」，无绿底命中态。

---

# HANDOFF · P1-09 战报与里程碑指标

## 行为变化

- **`milestoneGoal(mastered, deckTotal)`**：全书掌握达上限时刻度封顶为词书总量，避免 100/200 假象目标。

## 未验证

- 99→100 / 满书「本书完成」文案；`reportGroupStats` 三桶与末词补测锚点集成手测

## 下一步

- **P1-06**

---

# HANDOFF · P1-06 窄屏与滚动

## 行为变化

- 首页 `.screen-home` 纵向滚动；词池区不再垂直居中挤压；词量 pills `flex-wrap`。
- 验收 `.quiz-options` 可滚动，减轻选项被底栏遮挡。

## 未验证

- 320×568 / 375×667 截图对比；战报顶栏与滚动区 H5

## 下一步

- 进入 **P2** 前建议 README「P1 串联检查」+ 上文 P1-01/07/08 H5 手测

---

# HANDOFF · P2-02 长期复习试验

## 行为变化

- 设置抽屉 **长期复习试验** 开关（默认关）；关时调度与 P1 一致。
- **`src/core/longReview.ts`**：`WordProgress.longReviewStage/DueAt`；2/2 按需渐进加入；到期无提示快答升级 1→3→7 天；失败重置 1 天。
- **`scheduler.ts`**：`longReviewExperiment` 时 Pool1 优先到期词。
- **`longReviewMetrics.ts`**：本地 `vocab_long_review_metrics` 记录到期通过/失败（样本不足不展示推断）。

## 验证

```bash
npm test -- tests/core/longReview.test.ts tests/core/scheduler.test.ts
npm test && npm run type-check
```

**180** tests 全绿（含 5 条长期复习用例）。

## 未验证

- 真实跨 1/3/7 日历日用户记忆率；H5 开关切换与旧备份往返

## 下一步

- **P2-03**

---

# HANDOFF · P2-03 会话检查点与偏好持久化

## 行为变化

- 列表不再每次 `onShow` 强制 `showIpa/showMeaning=true`；仅清本页临时揭示。
- **`groupCheckpoint.ts` + `groupCheckpointSync.ts`**：键 `vocab_group_checkpoint`；保存 activeGroup、队列、study 记录与答题 UI；列表/答题 `onHide` 写入；战报清除。
- 验收关闭 **稍后继续 / 结束本组**；恢复失败校验词书/词包指纹后安全丢弃。

## 关键文件

`src/core/groupCheckpoint.ts`、`src/utils/groupCheckpointSync.ts`、`src/state/{quizSession,studySessionRecorder}.ts`、`src/pages/{list,quiz,index}/`

## 验证

```bash
npm test -- tests/core/groupCheckpoint.test.ts
npm test && npm run type-check
```

## 未验证

- H5：答第 6 题停反馈页 → 刷新 → 恢复反馈再继续；App 真机杀进程

## 下一步

- **P2-01**

---

# HANDOFF · P2-01 首页「现在学什么」

## 行为变化

- 首屏主按钮文案来自 **`homeLearningPlan.ts`**（继续学习/复测/列表/开新组）。
- 摘要行 **可复习 · 新词 · 已会抽查** 对齐本组计划分类；词池与词量收进 **调整本组**。
- 有效检查点一键继续；开新组前确认放弃检查点。

## 验证

```bash
npm test && npm run type-check
```

## 未验证

- 八种首页状态 H5 截图（新用户、冷却、未完成组等）

## 下一步

- **P2-04**

---

# HANDOFF · P2-04 战报下一步与首错专练

## 行为变化

- 有首错时主按钮 **只练首错 N 词**；固定 `first-wrong` 范围，不全书补词。
- **`battleReportPin.ts`**：子轮结束仍展示原战报首次正确率；**查看原战报** 入口。

## 验证

```bash
npm test -- tests/utils/firstWrongPractice.test.ts
npm test && npm run type-check
```

## 未验证

- H5：10 词错 2 → 首错专练 → 子轮结束仍为 80% 原战报

## 下一步

- **P2-05**

---

# HANDOFF · P2-05 音标自评与无障碍基础

## 行为变化

- **我已学过**（`phoneticsStudiedAck`）与 **检验通过**（`phoneticsPassed`）分离；课堂设置不可手动授予通过，仅检验完成或重置检验。
- 首页胶囊：**学过音标** 中性文案 vs **音标已通关**。
- 验收选项改为 `<button>` + `aria-label`；回忆遮罩为按钮，选项区 `aria-hidden` 至揭开。

## 未验证

- VoiceOver / TalkBack 全链路；列表左滑替代的轻量点按菜单（待补 `ListScanRow` 行内菜单）

## 验证

```bash
npm test && npm run type-check
```

## 下一步

- 建议 README「P2 串联检查」H5 手测 + 读屏抽测

---

# HANDOFF · 2027-01-02 全量审查后五批修复（业务逻辑 + UI 逻辑）

基于一次全仓静态审查（core/状态/同步/音频/UI）+ H5 实机走查后，按用户确认的「全部五批」范围实施。产品裁决：榜单标注「本地示例」；学习模型按审查报告建议全做；加 BETA 角标与版本号。

## 批次 1 · 正确性（4 项）

- **里程碑重复误报修复**：进验收的 `masteredBefore` 改用**全词书 + 验收口径**（`countVerifiedMasteredInDeck`），与结算 `masteredAfter` 同口径；修复已跨节点用户每组都弹「已突破 N」。`list.vue`（`enterQuiz`/`startRemedialQuiz`）、`quiz.vue#masteredInDeck`、`summary.vue` 同步。
- **专练 scope 透传**：`list.vue#enterQuiz` 改为 spread 保留 `activeGroup` 的 `practiceScope/source/reportSlice`，并把空词拦截前移到覆盖 activeGroup 之前；战报「继续星标/筛选专练」与子轮 `parentStudySessionId` 不再丢失。
- **「继续复测」误标修复**：`homeLearningPlan.ts` 仅当剩余队列存在真实 `isRetest` 项时显示「继续复测 · 剩 N 词」；普通首答中断显示「继续学习 · 第 x/y 词」。
- **备份导入补字段**：`importStorage.ts` longReview stage 白名单 `[1,2,3,4]` → 与 `LONG_REVIEW_STAGE_DAYS` 同源的 1–6；保留 `softCorrectCount` 与 `speechRate/doubleRead/readGapMs` 朗读设置；新增非法 stage 拒绝用例。

## 批次 2 · 数据/同步安全

- **ETag 链路修复**：`httpUni.ts` 透传 `res.header`（原丢弃导致 ETag 恒 null、`If-Match`/412 为死代码）。
- **手动拉取强校验**：`service.ts#runManualPull` applied 分支改走 `importStorageJson` 全量校验 + 快照写入/校验，损坏云端 JSON 不再直接落盘。
- **lemma 迁移一致性**：`settlement.ts` 冲突「用云端」与手动拉取均返回/落盘同一个 `migrateLemmaProgress(...).root`，修复未迁移 root 被节流写覆盖。
- **损坏自愈**：`bootstrap.ts` 捕获 `loadStorageRoot` 异常，坏原文转存 `vocab.progress.corrupt.<ts>` 侧车键并以默认 root 启动；`App.vue` 启动提示可从备份恢复；`main.ts` 加 `app.config.errorHandler`，App 端注册 `uni.onError`。
- **写盘韧性**：`appStorage.ts#flushAppStorage` 捕获配额/IO 异常、保留 pending 待重试并节流 toast；H5 注册 `pagehide` flush；清理 `App.vue` 调试日志。

## 批次 3 · 中断恢复与导航

- **列表续学入口**：`list.vue` 新增 `detectResumeCheckpoint`，存在同组 quiz/quiz-feedback 检查点时底部 CTA 变「继续验收 · 第 x/y 词」，点击经 `restoreGroupCheckpoint` 恢复；跳转时用 `suppressListCheckpointWrite` 阻止 list `onHide` 用 phase=list 覆盖 quiz 反馈态。
- **「记错了」空转保护**：`quiz.vue#onSlipCorrect` 检查回滚返回值，无内存快照（刷新恢复的反馈卡）时 toast 并停留；`QuizActionBar` 新增 `canSlipCorrect`，该态禁用按钮。
- **系统返回键**：quiz `onBackPress` 先关节奏 sheet 否则走 ✕ 同款确认；list 优先关词根抽屉/领读设置；index 优先关设置/选词/调整面板。
- **导航栈清理**：回首页/结束本组/战报下一批/音标回首页/无效会话跳转统一 `reLaunch`，消除硬件返回穿过陈旧列表/战报。
- 列表空组 CTA 禁用（`footerPrimaryDisabled`）。

## 批次 4 · UI/交互/合规

- **产品诚信**：`LeaderboardCard` 加「本地示例」角标与「榜单为本地演示数据，其他用户均为虚构示例，非真实排名」脚注，加载文案改「正在生成示例榜单…」。
- **BETA 标识（用户长期偏好）**：首页顶栏新增 Q 品牌标 + BETA 角标；设置「关于」加品牌锁、`v1.0.0 · 灰度公测通道`；`core/constants.ts` 新增 `APP_VERSION/APP_CHANNEL_LABEL`；`package.json` 版本对齐 1.0.0；`index.html` 补 title「QSwift 极简背词」、favicon、放开双指缩放。
- **错误/加载态**：首页（错误条+重试、CTA 联动禁用）、列表（整页重试/返回首页）、答题页（加载中文案 + 失败重试/返回列表）、浏览页（失败重试）补齐词库加载失败兜底。
- **暗色/对比度**：`--ink-3` 浅色 `#999→#6f6f6f`（≈4.6:1）、暗色 `#6b6b6b→#8a8a8a`（≈6.1:1），`--ink-2` 微调；SettingsDrawer 4 处硬编码 `#111/#6b7280` 换 token，3 个 switch 开启色跟随主题；list 领读/筛选/CTA/撤回 toast、browse chip、PhoneticsSegmentControl 硬编码白底/黑底全部改自适应 token。
- **无障碍/键盘**：quiz 新增 `aria-live="polite"` 反馈播报（答错补正确释义）；`h5PageKeyboard` 放行 Ctrl/Meta/Alt 组合键、焦点在 button 时把 Space/Enter 交还原生点击（鸭子类型重写，可 node 单测）；`IconFrameButton` 改原生 `<button>`；`BottomTabBar` 补 roving tabindex + 方向键；`shell.css` 加 `.sr-only`、`:focus-visible` 描边、`prefers-reduced-motion` 全局降级；搜索/WebDAV 输入字号 ≥16px 防 iOS 聚焦放大。
- **桌面快捷键条按页切换**：`DeviceShell.vue` 依 hash 输出 quiz/list/browse/phonetics/summary/home 对应按键提示。

## 批次 5 · 学习模型与统计（产品行为变化）

- **提示重测不晋升**：`quiz.ts` 重测晋升分支增加 `!usedIpaHint`；提示辅助的重测答对保留 1/2，等待无提示验证，反馈文案「已用提示 · 本次不计」与落库一致；补 hinted-retest 测试。
- **双口径掌握**：新增 `countVerifiedMasteredInDeck/countManualMasteredInDeck`；里程碑（首页横幅 + 战报）与 rank 资产/段位/「我」的榜单词数只计验收掌握（`isMasteredManual!==true`），首页与战报展示「验收 X · 扫读标记 Y」，`GlobalAssetCard` 显示「另有扫读标记 N 词（不计入段位）」；词库覆盖率仍含手动标记。
- **到期积压弹性配额**：`scheduler.ts` all 模式按 pool1 到期积压动态调配比（≥1 组 → pool1 55%，≥2 组 → 70%），到期词在 pool1 桶内本就优先排序；轮换重试加「不得短于原结果」保护；补两档调度测试。
- **统计口径修复**：`todayLearnedCount` 改为按 `word_id` 对父轮/首错子轮/补测轮去重（无 items 的旧记录回退求和）；学习流水追加时按 180 天 + 500 条滚动裁剪；`studySessionRecorder` 新增 pause/resume 与 `activeMs` 口径，`duration_ms` 扣除后台暂停，检查点透传 `studyPausedMsAccum`，quiz onHide/onShow 接线。
- **一致性**：浏览页手动「移回待加强」`lastValidHitAt:0→now`（恢复 30 分钟冷却牙齿）；Pool1 答错降级时清空旧 longReview stage/dueAt；`recordAnswerStats` 新增 `countAsNewConsolidate` 参数，提示作答/冷却拦截/已在 1/2 的词不重复进「本轮新增巩固」。

## 关键文件

`src/core/{quiz,scheduler,importStorage,studySessionLog,groupCheckpoint,constants}.ts`、`src/state/{quizSession,studySessionRecorder,appStorage}.ts`、`src/utils/{homeLearningPlan,deckMastered,rankCalculator,h5PageKeyboard,groupCheckpointSync}.ts`、`src/adapters/sync/{httpUni,service,settlement}.ts`、`src/adapters/storage/bootstrap.ts`、`src/pages/{index,list,quiz,summary,browse}/*.vue`、`src/components/{DeviceShell,IconFrameButton,BottomTabBar,QuizActionBar,SettingsDrawer}.vue`、`src/components/rank/{LeaderboardCard,GlobalAssetCard,RankView}.vue`、`src/styles/{tokens,shell}.css`、`index.html`、`vitest.config.ts`、`package.json`；新增 `tests/utils/deckMastered.test.ts`，扩充 quiz/importStorage/rankCalculator/scheduler/studySessionLog/studySessionRecorder/h5PageKeyboard 测试。

## 验证（2027-01-02 16:15）

```bash
npm run type-check   # vue-tsc 0 错
npm test             # 59 files / 250 tests 全过（原 228，新增 22）
npm run build:h5     # DONE Build complete（含 postbuild 音频拷贝）
```

H5 冒烟（dev + CDP）：首页 BETA 角标/品牌标/上下文快捷键条正常、无 console error；首页→列表→答题→答对→检查点 quiz-feedback 落盘；首页 CTA 实测显示「继续学习 · 第 1/20 词」（误标已修）；恢复的反馈卡完整渲染且「记错了」为禁用态；榜单「本地示例」标识在 DOM 中。

## 未验证 / 待真机

- CDP 自动化环境里 uni `ActionSheet` 动画在后台节流时出现一次遮罩残留，导致「稍后继续」点击后的落地页与列表新 CTA 未能完成最后一次自动走查；逻辑经类型/单测与此前同路径手测覆盖，建议人工 H5 复跑：答题→✕→稍后继续→**列表底部应显示「继续验收 · 第 x/20 词」**→点击应恢复反馈卡。
- Android 真机：`onBackPress` 与 ActionSheet 冲突、WebDAV ETag/412 真机行为、备份损坏隔离 toast、iOS 输入缩放修复。
- 读屏（VoiceOver/TalkBack）实测 aria-live 播报与 tabs 方向键。
- 报告中未纳入五批施工顺序的遗留项仍未做：音频预取 CDN Base 拼接/Blob URL 释放、英音内置音频补齐、WebDAV 密码 Keystore 加密/`allowBackup=false`、34MB 音频生成物的 git 索引治理、`vue-i18n` 死依赖裁剪、音标测验进度持久化与 phonetics/phonics 命名统一、列表左滑撤回墓碑清理。

---

# HANDOFF · 2027-01-02 第二轮遗留清理（审查报告尾部事项）

承接上一轮尾部遗留清单，完成所有**可在代码内验证、低风险**的项目；高成本/不可逆/依赖打包工作流的三项保留为决策门（见末尾），未擅自执行。

## 行为变化

- **音频预取 URL 修复**：`prefetchWordAudio`（`adapters/audio/fallback.ts`）不再把词包内相对 `audioUrlUs`（如 `kokoro/cet4_full/us/x.mp3`）原样交给缓存，改为复用 `buildFallbackSources` 的完整解析（相对地址经 `joinBaseUrl` 拼镜像/CDN Base），且只预取 `http(s)` 完整地址——未配置 Base 时直接跳过，消除每组最多 100 个无效请求；human_first 真人轨分支行为不变。`prefetchGroup`（`adapters/audio/index.ts`）加 6 并发上限的 worker 池。
- **Blob 内存泄漏修复**：`SingletonPlayer`（`adapters/audio/singletonPlayer.ts`）跟踪当前 H5 `blob:` ObjectURL，终态 cleanup 与 `stop()`/换曲时精确 `URL.revokeObjectURL`；同时把 ended/error 监听引用存字段并在 `stop()` 显式移除，修复打断播放后旧闭包监听滞留、新曲结束时旧回调重复触发。
- **左滑撤回不留墓碑**：`ListSwipeUndoPayload` 新增 `existedBefore`（`core/types.ts`）；`swipeMaster` 记录左滑前是否已有进度；`applyListSwipeUndo`（`core/session.ts`）对"本次新建的 pool1 行 + 全新快照"直接删除记录，保持"无记录=新词"稀疏不变量；已有进度的词仍走快照回滚（保留星标/reviewCount）。
- **死依赖裁剪**：卸载 `vue-i18n@9`（全仓零引用），package.json/package-lock 同步（移除 4 个包），版本号保持 `1.0.0`。
- **git 卫生（安全部分）**：`.gitignore` 新增 `src/static/audio/`——该目录是 `scripts/copy-static-audio.js` 的构建镜像（源在根 `static/audio`，全量包走 Releases/R2）；规则已验证命中镜像 mp3 且不影响 `src/static/logo.png`，`git status` 未跟踪项从约 3 万降至不再出现该目录噪声。
- **音标通关测验中断持久化**：新增 `composables/phonicsQuizCheckpoint.ts`（版本化结构 + 口音一致性 + 下标/选中态校验，uni.storage 守卫，node 安全降级）；`usePhonicsQuizSession` 启动同步恢复同口音未完成测验，任意状态变化防抖级 watch 落盘，完成/空队列自动清键。切 Tab、离页、杀进程后重进可回到原题与反馈态。

## 关键文件

`src/adapters/audio/{fallback,index,singletonPlayer}.ts`、`src/core/{types,session}.ts`、`src/composables/{usePhonicsQuizSession.ts,phonicsQuizCheckpoint.ts}`、`.gitignore`、`package.json`/`package-lock.json`；测试：`tests/audio/fallback.test.ts`（+2）、`tests/core/session.test.ts`（+1）、新增 `tests/composables/phonicsQuizCheckpoint.test.ts`（5 例）。

## 验证（2027-01-02 16:35）

```bash
npm run type-check   # vue-tsc 0 错
npm test             # 60 files / 258 tests 全过（上轮 250，新增 8）
npm run build:h5     # DONE Build complete
```

## 决策门结论（2027-01-02 用户确认）

1. **英音内置音频补齐 → 暂缓**：等当前并发音频产线会话结束后再跑 `pipeline/audio` 的 Kokoro UK 合成（全量约 65 分钟）或走 CDN/离线包分发；期间英音单词回落在线/TTS，功能不受影响。
2. **WebDAV 凭据与 `allowBackup=false` → 出操作指引**：已写入 `docs/ANDROID-TEST.md` §9（离线打包 `AndroidManifest.xml` 的 `tools:replace` 片段、云打包最小原生插件方案、凭据现状与 HTTPS/第三方密码建议）。结论：`manifest.json` 无 `allowBackup` 键，真 Keystore 需原生插件，本轮不做弱混淆。
3. **git 索引清理 → 只提供命令，用户自行择机执行**（当前工作区有另一会话的大规模音频重组，避免索引纠缠）：

```bash
cd /Users/san/Documents/10-ai/minimalist-vocab
# 先看将要取消跟踪的文件（不改动）
git ls-files src/static/audio | wc -l          # 521（构建镜像，.gitignore 已忽略新增）
git ls-files static/audio | wc -l              # 521（规范音频源）
# 仅取消跟踪构建镜像（磁盘文件保留），推荐先执行这一条
git rm -r --cached src/static/audio
# 若决定音频全部改走 Releases/CDN、根目录也不再跟踪，再执行（影响面更大）
# git rm -r --cached static/audio
git status                                      # 确认暂存内容后再自行提交
```

4. **phonetics/phonics 命名统一 → 暂缓**：跨约 15 个文件的纯内部重命名、零用户价值且易与并发工作冲突，后续与音标/音频改动同批做纯重命名 PR。

---

# 契约同步 · SPEC v1.0.7（2027-01-02，提示词包维护会话）

工程契约由 v1.0.6 升级至 v1.0.7：已落盘 `docs/SPEC-v1.0.7.md` 与新版 `docs/ARBITRATION.md`；原 `docs/SPEC-v1.0.6.md` 与 `prompts/SPEC-v1.0.6.md` 已移除（git 历史可恢复）。仓库内 `prompts/` 提示词包副本同步更新，全部 Prompt 的工程根路径改为 `/Users/san/Documents/10-ai/minimalist-vocab`。本会话只改契约文档与提示词包，未触碰 `src/`、`pipeline/` 与其他会话的进行中改动。

## v1.0.7 要点（首页/壳层契约，与本仓现状对照）

1. 底部双 tab 应用壳（学习 | 段位，黑白灰、无徽章动效，心流页隐藏）——本仓已有 `BottomTabBar.vue` 与 rank 页，方向一致；段位冻结为纯数据分档（每百词一段，§3.6）。
2. 首页改版契约（§3.1）：里程碑主卡（百词标尺保留 + 掌握率小字）、双列入口（全部词库 / 星标词汇）、本轮学习配置区（配比副文案 + 2×2 宫格 + 折叠）、继续学习横幅；主按钮「开始本组 N 词 →」重抽时直接释放旧组、不弹确认。
3. 新增 §6.3 `vocab.activeGroup.v1` 进行中本组独立键契约（不进 StorageRoot、不同步、不备份）——与本仓 groupCheckpoint/列表续学入口机制语义重叠，后续对齐时统一命名与写入时机。
4. 冻结与重申：词数档位仅 10/20（拒绝 30/35）；语义色仅限 4 选 1 反馈卡，首页徽章/胶囊/tabBar 一律黑白灰，音标已通关 = 实心黑；星标入口只落列表浏览态、不扩 scheduler mode。
5. P05/P06 提示词已按 v1.0.7 重写；P06 新增 `mode=browse-all / browse-starred` 浏览态契约，与本仓既有 `pages/browse` 收敛。

## 未决问题（下一次契约对齐会话拍板，禁止静默发挥）

- **§3.6 禁止排行榜 vs 现网榜单卡**：v1.0.7 §3.6 明确段位页禁止排行榜/勋章；本仓已上线 `LeaderboardCard`（本地示例角标 + 诚信脚注）。需拍板：修订 SPEC 放宽（认可本地示例榜）或下线榜单卡。
- **双口径掌握 vs §3.6 单一口径**：本仓已区分「验收掌握 / 扫读标记」且段位只计验收掌握；v1.0.7 §3.6 沿用 core `countMastered`（pool===1 含左滑手动）。对齐时需把双口径写入契约，或明确段位口径。
- **§6.3 activeGroup vs groupCheckpoint**：两套恢复机制语义重叠，需统一为本仓实现或按 §6.3 键收敛。

---

# 首页改版 · 方案一对齐 SPEC v1.0.7（2027-01-02 提示词包会话）

用户四项拍板（方案一 / 主卡角标换掌握率% / 待复习并入左列副行 / 继续横幅+主按钮双结构）后落地。仅改 `src/pages/index/index.vue`、`src/pages/browse/browse.vue`（新增 ?starred=1 入口参数）、`src/components/SettingsDrawer.vue`（关于区补一行词书发音说明），未触碰音频重组会话的文件。

## 行为变化（首页）

- 主卡右上角工程文案（首包离线音频已就绪 / Kokoro 统一发音…）→「掌握率 N%」；deck 工程说明移至 ⚙ 设置·关于。
- 主卡底部单行过载入口（全部词库清单·★·↻·⏰）→ 双列入口：全部词库 N（副行 冷却 X · 待复习 Y）｜★ 星标 N（副行 专练与筛选）；红⏰ emoji 移除（语义色红线）；星标 0 时入口置灰仍可点击。
- 孤行「可复习/新词/已会抽查」并入「本轮学习配置」区副文案：推荐配比=「智能配比构成：可复习 X · 新词 Y · 已会抽查 Z」，专项模式=「专项突破 · 仅取该池就绪词」；删除与之重复的 compose-hint。
- 配置区默认展开（adjustOpen 初始 true），头部「本轮学习配置｜收起 ▴/展开 ▾」；2×2 宫格改卡片式：推荐配比（黑底）/待加强/陌生词/保级抽检，徽标为池标识（选中态变 ✓ 已选）。
- CTA 双结构（契约 §3.1）：存在未完成本组或复测检查点时，主按钮上方显示浅灰横幅（左=homePlan.primaryLabel，右=继续学习 ›，点击走 onPrimaryLearn 恢复检查点）；主按钮固定「开始本组 N 词 →」，点击直接释放旧组（clearGroupCheckpoint + clearActiveGroup + 轻提示「已开启新组，原未完成组已释放」，不弹确认）。
- 音标已通关胶囊改实心黑（.pill-tag.passed），对齐 §1.2。

## 验证（2027-01-02 17:58）

```bash
npm run type-check   # vue-tsc 0 错
npm test             # 61 files / 279 tests 全过
```

H5 dev（localhost:5173）可预览。Playwright 截图因浏览器 Target crashed（环境问题，chromium/chrome 均崩）未完成，需人工打开预览确认视觉。

## 已知缺口 / 后续

- 百词标尺刻度仍为 deckProgressTicks 百分比式（100 词书显示 0/25/50/75/100），与 §3.1「动态百词绝对刻度」的严格对齐留待下轮。
- 未提交 git：本会话改动与音频重组会话同工作区，提交时机与拆分由用户决定。

---

# 英音全量慢化 0.85 · 播放层耦合修复（2027-01-02 傍晚，背单词会话）

用户指令「英音全量合成，要求读得慢一点」。先出 3 词 × 0.92/0.85/0.80 真实 Kokoro 小样（`/tmp/uk-speed-samples/`）耳测，用户拍板 **0.85 + 先 cet4_core 试点再全量**，并确认 **英音默认轨在 App 内以 1× 播放烤入慢音**。

## 音频生产（pipeline）

- 音色/规格不变：`bf_emma` / `en-gb` / Kokoro speed=0.85 / 44.1kHz 单声道 / 48kbps MP3，输出 `static/audio/builtin/uk/{id}_{h6}.mp3`。
- cet4_core 试点 1800 词（`synth_challenge_100.py --accent uk --speed 0.85`，约 11 分钟，0 失败），状态 `.build_state_cet4_core_uk_normal_*tic_audio_builtin_uk.json`。
- 新增去重续跑驱动 [synth_uk_slow_union.py](file:///Users/san/Documents/10-ai/minimalist-vocab/pipeline/audio/synth_uk_slow_union.py)：联合 cet4_core/cet4_full/cet6_inc/cet6_full/kaoyan_full 去重为 **7166** 个唯一词，复用试点 1800，新合成 **5366**，独立断点 `.build_state_uk_slow085_union.json`（逐词落盘），结束统一回写各包 `audioFileUk/audioHashUk`；challenge_100（c100_* 独立命名空间）用 `--force --speed 0.85` 另跑 **100**。合计新合成 **7266 个，0 失败**，日志 `pipeline/audio/uk_slow085_cet4_core.log`、`pipeline/audio/uk_slow085_union.log`。
- 回写后引用完整性脚本校验：6 包共 **20251** 个词条的 `audioFileUk` 全部命中磁盘文件，**0 缺失**；`rsync -a static/audio/builtin/uk/ src/static/audio/builtin/uk/` 已同步 H5 目录；`npm run build:h5` 成功（postbuild 同步 22426 mp3）。
- **旧 speed=1.0 英音文件（约 7480 个 / 33MB）已无任何词包引用但暂未删除**（与 WorkBuddy 会话共用工作区，删除时机留给用户）。安全清理方式：按 6 包 `audioFileUk` 建引用集合后删除 `static/audio/builtin/uk/` 与 `src/static/audio/builtin/uk/` 中未被引用的 `*.mp3`（保留 `slow/` 子目录与新 hash 文件），可先 dry-run。

## 播放层（src）

- [speechRate.ts](file:///Users/san/Documents/10-ai/minimalist-vocab/src/utils/speechRate.ts) 新增两个纯函数：
  - `resolveWordPlaybackRate(accent, variant, rate)`：UK normal 在全局语速为默认 0.85（或缺省）时返回 **1**，避免「烤入 0.85 × 播放 0.85」双重放慢；用户显式选 0.75/0.95/1.0 仍生效；US 与 slow 变体不变。
  - `resolveSlowRepeatRate(accent, rate)`：双读「慢速复听」缺原生慢轨时，UK 兜底用 **1×** 播放烤入慢音（不再 0.78 二次拉伸到≈0.66 产生金属感）；US 保持 0.78 策略。
- [adapters/audio/index.ts](file:///Users/san/Documents/10-ai/minimalist-vocab/src/adapters/audio/index.ts) 正常播放路径与 slow 兜底路径分别接入上述函数；新增 3 个单测（`tests/utils/speechRate.test.ts`）。

## 验证（2027-01-02 18:02）

```bash
npm run type-check   # vue-tsc 0 错
npm test             # 61 files / 280 tests 全过
npm run build:h5     # DONE Build complete（22426 mp3 postbuild 同步）
```

## 注意

- 同一工作区有 WorkBuddy 代理会话并行（首页 SPEC v1.0.7 改版、其自身的 build/音频拷贝），本会话只改 `pipeline/audio/synth_uk_slow_union.py`、`src/utils/speechRate.ts`、`src/adapters/audio/index.ts`、`tests/utils/speechRate.test.ts`、`static/data/pack_*.json` 与音频资产，与其源码改动不重叠；提交拆分由用户决定。
- 英音 `audioUrlUk` 远程相对路径未在本轮改写（播放链 builtin 优先，不受影响）；如后续走 CDN 分发 0.85 英音，需重跑发布/清单流程。

---

# 首页二次极简化 · 单按钮 + 配置弹层（2027-01-02 三次拍板）

用户看真机后拍板：首页仍太复杂 → 配置收进底部弹层、单按钮「开始学习」。新增 `src/components/ConfigSheet.vue`（骨架复用 DeckPickerSheet），改 `index.vue`、`browse.vue` 无改动、契约三处同步（SPEC §3.1 重写交互 / ARBITRATION C19 / P05 v3）。

## 交互契约（最终形态）

- 主按钮单状态机：有未完成本组/复测检查点 → 「继续列表 · 剩 N 词 / 继续复测 · 剩 N 词 / 继续学习 · 第 x/y 词」，点击恢复检查点/活动组，不弹层；无 → 「开始学习」→ ConfigSheet（预选上次配置）→ 确认键「开始本组 N 词 →」（N=当前 mode/size 即时调度实际词数，0 禁用）→ startFreshGroup 写 activeGroup 进列表。
- 首页结构收敛为：顶栏 + 掌握卡（双列入口保留）+ 单 CTA；配置宫格/容量档/冷却提示全部只在弹层内出现。
- 上轮的继续横幅与首页配置区整体退役（含相关 CSS 清理）。

## 验证（2027-01-02 18:19）

```bash
npm run type-check   # vue-tsc 0 错
npm test             # 61 files / 280 tests 全过
```

## 已知缺口

- onBackPress 已把 configSheetOpen 纳入优先关闭链；弹层内切词数会实时写 settings（沿用原行为）。
- 未提交 git；与音频重组会话同工作区，提交由用户统一处理。

## 附记 · ConfigSheet 视觉重构（2027-01-02 18:51，用户四点规格）

- 头部「关闭」文字按钮 → 28×28 浅灰圆形 × 图标按钮。
- 2×2 宫格：repeat(2,1fr) 严格等宽 + width:100%（左右边缘与标题/确认键对齐），卡片 padding 12px 14px、radius 12px，uni-app button 默认样式重置（margin/::after），未选中=浅灰底+细边框、徽标改小胶囊。
- 词数区：新增「本轮词数」小标题 + 浅灰圆角容器（padding 4px, radius 12px）分段滑块；自定义档 flex 1.4 加宽 + ✎ 图标，消除省略号截断。
- 确认键：全宽 48px 大圆角胶囊。
- 选中态沿用并行主题会话的 --accent/--accent-contrast 单出口令牌（tokens.css 已定义 = var(--ink)/var(--bg)），未硬编码颜色。
- 验证：vue-tsc 0 错；npm test 70 files / 314 tests 全过。

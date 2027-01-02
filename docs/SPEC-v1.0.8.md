# 极简背词（Minimalist Vocab）产品设计与工程规格说明书（SPEC v1.0.8）

**文档状态**：工程契约冻结版（Frozen for Engineering）
**对齐原型**：`prototype_v10.html`（本地文件：`/Users/san/Downloads/v10.html`）；【v1.0.7+】首页与段位页布局以本 SPEC §3.1 / §3.6 为准（覆盖原型），其余屏仍以 v10.html 为准。
**目标平台**：Uni-app（Vue 3 + TypeScript + Vite），一套代码多端编译。首发目标 = Android APP（uni-app App 端，HBuilderX 云打包出测试 APK，上架前换自有证书）；H5 网页端作为开发调试与轻量使用形态，微信小程序端列入后续里程碑。
**基线**：本版以 v1.0.7 全文为基线，修订 §2 核心状态机/调度契约；§3–§6 除明示修订外逐字沿用 v1.0.7。

## v1.0.8 变更记录（2027-01-02）

1. **进阶调度引擎**（§2.2）：Pool 2 跨轮冷却从单一 30 分钟升级为 **5 档阶梯表**（30m / 12h / 2d / 6d / 15d），由 `step∈[0,4]` 与 `lastValidHitAt` 共同决定下次可计次时刻；`normalizeLegacyProgress` 为 v1.0.7 备份补齐 `step` / `fastStreak` / `lapses`（见 §2.3）。
2. **反应阈値 P72 动态标定**（§2.2）：设备级 `TimingTelemetry` 环形缓冲（50 槽）收集词长归一化耗时；样本 ≥15 时 `thresholdMs = clamp(P72×词长因子, 2400, 4800)`，不足 15 条冷启动 3600ms；静态词包 `thresholdMs` 回退见 `computeDynamicThresholdMs`。
3. **近 10 题错误率驱动的三池动态配比**（§2.2）：推荐模式 `mode=all` 在无明显长期复习积压倾斜时，用 `recentWrongInLast10` 调整池份额（默认 50/30/20；错误率 ≥30% → 85/10/5；复习债为空且错误率 ≤10% → 20/65/15）；缺额仍按 Pool2 due → Pool3 → Pool1 回填并 **轮询交错** 出组。
4. **复习债紧急度与每日上限熔断**（§2.2）：到期 Pool2 词按 `urgency = 0.6×逾期比 + 0.4×错误倾向` 降序排期，单日清偿上限默认 **60** 词（`SchedulerConfig.dailyDebtCap`），超出部分 `deferredCount` 顺延次日，禁止静默超量灌组。
5. **Pool 2→Pool 1 轻量拼写毕业门禁**（§2.3 / §3.3）：常规 4 选 1 达 2/2 条件时 `justGraduated=true` 且暂留 `pool=2, validHits=2`，进入挖空拼写确认；`pass` 经 `confirmPool1Graduation` 正式计入掌握；`fail`/`skip` 按 SLOW_HIT 回退 Pool 2（`validHits=1`，`fastStreak=0`，**0.6×当前 step 冷却**），可下一轮重走 4 选 1。
6. **Schema**：`StorageRoot.schemaVersion` 仍为 **1**；新增独立键 `vocab.timingTelemetry.v1` 承载稀疏遥测（§6.4）；`WordProgress` 增可选字段 `step` / `fastStreak` / `lapses` / `lastPracticedAt` 等，导入时缺省走迁移函数，禁止破坏稀疏不变量。

## v1.0.7 变更记录（2027-01-02）

1. 首页信息架构改版（§3.1 重写）：新增本轮学习配置区（配比副文案 + 2×2 宫格 + 折叠）、主卡底部双列入口（全部词库 / 星标词汇）、未完成本组「继续学习」横幅、主卡掌握率小字；百词标尺与满百黑底横幅【拍板保留】，仅叠加掌握率小字。
2. 新增底部双 tab 应用壳（学习 | 段位）与 §3.6 段位视图（【拍板采纳 tabBar，走契约修订】）：段位为真实掌握量的百词分档纯数据视图，零勋章、零连击、零排行榜；tabBar 仅在首页与段位页显示，心流页隐藏。
3. 新增 §6.3 进行中本组持久化契约：独立存储键 vocab.activeGroup.v1，不进 StorageRoot（schemaVersion 仍为 1，无需迁移）、不参与 WebDAV 同步与备份导出。
4. 星标入口落点冻结：首页星标入口仅进入列表页星标筛选浏览态，不新增抽组模式，scheduler mode 保持 all|pool1|pool2|pool3 不扩。
5. 不采纳项（后续执行 AI 不得再提）：首页彩色状态徽章与 mint 绿通关标（§1.2 红线 3 维持，音标已通关 = 实心黑）；删除百词里程碑标尺。【2027-01-02 二次拍板（A）修订】本组词数采纳 10/20/30/自定义整数（域 5–100）对齐真机现状（原「冻结 10|20」作废），35 并入自定义档，从"不采纳项"移出。
6. StorageRoot schema 零变更，P02 已实现 API 零变更；本版全部改动落在 UI 壳层与新增只读视图、独立存储键。
7. 【2027-01-02 三次拍板：首页极简化】配置区从首页移入「本轮学习配置」底部弹层；主按钮改单按钮状态机（有未完成本组 = 直接恢复不弹层；否则「开始学习」→ 弹层 → 「开始本组 N 词」确认）；继续学习横幅删除（语义并入主按钮）；容量档 10/20/30/自定义 随弹层呈现。

## v1.0.6 变更记录（2027-01-01）

1. 存储与同步防覆盖加固：§2.3 StorageRoot 拆分 progressUpdatedAt 与 settingsUpdatedAt，明确 progress 稀疏存储契约并补入 phoneticsPassed；§6.2 WebDAV 目录改用纯 ASCII 路径 /minimalist-vocab/progress.json，明确 MKCOL 返回 201/405 幂等判定，增加本地 lastSyncedRemoteUpdatedAt 校验阻断跨设备盲覆盖。
2. 核心状态机边界闭环：§2.2 明确默认推荐配比下禁止抽取未过 30 分钟冷却期的 Pool 2 词，补齐三词池缺额回填顺序与全冷却提示；§3.2 明确左滑掌握后 撤回 须同步移除补入词以维持组内词数守恒；§3.3 明确命中态点击 记错了 须还原命中前的 lastValidHitAt 时间戳。
3. 视图入口与词库/音频工程细节补齐：§3.1 首页顶栏补入 ⚙ 设置/同步与备份入口；§4 规定音频文件采用 {wordId}_{hash6}.mp3 携带内容短 Hash 实现缓存穿透与同形异义词隔离，并要求 App 端复用单例音频上下文消除连读启播延迟；§5.2/§5.3 强制要求 4 选 1 干扰项与 meaning 保持相同词性前缀。
4. 沿用 v1.0.5 基线：首发 Android APP、WebDAV 端能力矩阵、§5.4 音频四方案对比与 A+B 推荐组合、冷却仅认 30 分钟。

---

## 1. 产品定位与设计哲学

### 1.1 核心痛点与解法

- 痛点：传统背词软件充斥打卡社交、开屏弹窗、等级勋章、多屏复杂例句与持续跳动的视觉干扰，打断用户的"听音—跟读—记忆—快选"心流。
- 解法：
  1. 整词多维扫描 + 零视觉干扰跟读：不拆分单字卡片，一屏展示本组单词（默认 10 词/20 词可配），通过音节圆点切分、重音加粗、可调停顿领读与静态整行底色引导完成高效输入。
  2. 25 字内精准记忆秘诀（💡）：用词根词缀拆解、形近对比或场景联想替代冗长词典例句，实现一眼记牢。
  3. 真实词汇量里程碑：拒绝虚高"已学词数"，只有经过间隔重复且快速反应答对 2 次（2/2） 的单词，才计入里程碑进度条。
  4. 段位即进度刻度：【v1.0.7】底部「段位」页仅是真实掌握量的百词分档视图（每 100 词一段，纯数据），与打卡、连击、排行榜、勋章无涉——段位不是奖励，是刻度。

### 1.2 视觉与交互红线

1. 95% 极简黑白灰：主背景 #FAFAFA，卡片白 #FFFFFF，主文字与主按钮 #111111，边框 #E5E7EB。
2. 零跳动声波动效：跟读与播音期间禁止任何跳动竖杠、波纹缩放或呼吸灯动画，避免分散大脑听觉与拼写记忆注意力。
3. 克制的功能语义色（仅限 4 选 1 加强卡）：仅在 4 选 1 验收第二拍反馈卡使用薄荷浅绿（#F0FDF4 命中）与绯红浅粉（#FEF2F2 选错/不认识），其余页面严格保持黑白灰（【v1.0.7 重申】首页状态徽标、音标通关胶囊与 tabBar、段位页同样禁止彩色，音标已通关 = 实心黑标）。
4. 零鸡汤结算：回合结束仅呈现 3 项硬核掌握数据与连刷入口，绝不出现烟花、彩带、虚拟勋章或感性鼓励文案。

---

## 2. 系统架构与核心数据契约（供 src/core/ 实现）

本系统采用 UI 与核心引擎完全解耦 的架构，所有算法、状态机与存储逻辑均收敛于无平台依赖的 src/core/ 纯 TypeScript 模块中。

### 2.1 核心 TypeScript 数据模型

```ts
/** 词汇所属三词池编号：1=已掌握保级池 | 2=待加强巩固池(1/2) | 3=陌生攻坚池(0/2) */
export type PoolId = 1 | 2 | 3;

/** 词书包元信息 */
export interface DeckMeta {
  id: string;
  name: string;
  totalCount: number;
  isBuiltinOffline: boolean; // 是否随首包内置完整离线音频
}

/** 词条静态词库数据（离线清洗流水线生成，见 §5） */
export interface WordItem {
  id: string;
  deckId: string;
  word: string;
  syllables: string[];       // 音节切分，如 ['com', 'pre', 'hen', 'sive']
  stressIndex: number;       // 主重音所在音节下标（0-based）
  ipa: string;               // 国际音标，如 '/ˌkɒmprɪˈhensɪve/'
  meaning: string;           // 精简中文核心释义，如 'adj. 全面的'
  distractors: [string, string, string]; // 3个与 meaning 同词性前缀的高混淆度形近/近义干扰项
  mnemonic: string;          // <=25字记忆秘诀（不含前缀）
  thresholdMs: number;       // 有效快速反应时间上限（ms），随词长动态标定
  audioUrl?: string;         // 远程 CDN 音频地址（按组预取落盘，文件名含短 Hash）
}

/** 单词动态学习进度（稀疏数组元素；见 §2.3） */
export interface WordProgress {
  wordId: string;
  pool: PoolId;
  validHits: 0 | 1 | 2;
  /** 阶梯冷却锚点：下次可计次 = lastValidHitAt + COOLDOWN_LADDER_MS[step] */
  lastValidHitAt: number;
  lastPracticedAt?: number;
  isStarred: boolean;
  isMasteredManual: boolean;
  reviewCount: number;
  updatedAt: number;
  deviceId: string;
  longReviewStage?: 1 | 2 | 3 | 4 | 5 | 6;
  longReviewDueAt?: number;
  softCorrectCount?: number;
  /** Pool2 阶梯档位 0–4，默认由 normalizeLegacyProgress 补齐 */
  step?: number;
  /** 连续 FAST_HIT，用于 step≥2 毕业判定 */
  fastStreak?: number;
  /** 答错回落次数，参与复习债紧急度 */
  lapses?: number;
}

/** 设备级耗时遥测（独立存储键 §6.4；内存态见 src/core/scheduler/types） */
export interface TimingTelemetry {
  samples: number[]; // 长度 50，词长归一化毫秒
  head: number;
  count: number;     // 有效样本数 ≤50
}

/** 单次 4 选 1 作答判定结果 */
export interface QuizAnswerResult {
  wordId: string;
  isCorrect: boolean;
  isFastValid: boolean;
  isCooldownBlocked: boolean;
  promotedToPool1: boolean;
  /** 常规路径已达 2/2 条件，待拼写门禁后才正式掌握 */
  justGraduated: boolean;
  newValidHits: 0 | 1 | 2;
  newPool: PoolId;
  requeueInSession: boolean;
  softBumpedToPool2: boolean;
}
```

### 2.2 三词池调度、阶梯冷却与计分算法

#### 2.2.1 Pool 2 五档阶梯冷却

| step | 跨轮间隔（自上次有效写入 `lastValidHitAt` 起） |
|------|-----------------------------------------------|
| 0 | 30 分钟 |
| 1 | 12 小时 |
| 2 | 2 天 |
| 3 | 6 天 |
| 4 | 15 天 |

- 判定：`pool===2 && validHits===1` 时，若 `now < lastValidHitAt + COOLDOWN_LADDER_MS[step]` 则视为冷却中（`isPool2InCooldown`），**推荐配比默认不抽冷却中 Pool2**（专项 Pool2 仍可练手且 `practiceOnlyCooldown`）。
- 阶梯推进（`applyLadderTransition`）：Pool3 `FAST_HIT` → Pool2、`step=0`、`fastStreak=1`；Pool2 `FAST_HIT` → `step+1`（封顶 4）、`fastStreak+1`，当 **`step≥2` 且 `fastStreak≥2`** 时置 `justGraduated`（`validHits=2` 仍留 Pool2，等待拼写门禁）；`WRONG` → `step=max(0,step-2)`、`fastStreak=0`、`lapses+1`；`SLOW_HIT`/`HINT_USED` → `fastStreak=0` 并刷新冷却锚点（慢速路径按当前 step 的 **0.6×** 间隔处理）。
- Pool1 抽检 `WRONG` → 回落 Pool2、`validHits=1`、`step=1`，清空长期复习字段。

#### 2.2.2 反应阈値（P72 × 词长归一化）

- 归一化耗时：`normalizeElapsedMs = elapsedMs / lengthFactor(word)`，`lengthFactor = clamp(lenLetters/5, 0.88, 1.38)`（仅统计英文字母）。
- 样本入环：有效 `elapsedMs ∈ (200, 8500]`；环大小 **50**（`TELEMETRY_RING_SIZE`）。
- 动态阈値：`samples<15` → **3600ms**；否则 `thresholdMs = clamp(P72(normalizedSamples)×lengthFactor, 2400, 4800)`。运行时优先 `computeDynamicThresholdMs(telemetry, word)`；词包字段 `thresholdMs>0` 可作离线回退。
- 静态流水线烘焙公式（§5.2 兼容）：`3600 + max(0, len-5)×180`，上限 5400ms。

#### 2.2.3 推荐配比、错误率与复习债

1. **动态三池配比**（`buildSessionBatch`，仅 `mode=all` 且无长期复习强倾斜时）：
   - 基准：**50% Pool2 due / 30% Pool3 / 20% Pool1**；
   - `recentWrongInLast10 ≥ 3`（错误率 ≥30%）→ **85% / 10% / 5%**；
   - **复习债为空**且 `recentWrongInLast10 ≤ 1` → **20% / 65% / 15%**；
   - 缺额回填后按 **Pool2→Pool3→Pool1 轮询交错** 输出本组词序（避免同类扎堆）。
2. **长期复习积压倾斜**（沿用 v1.0.7 语义）：开启长期复习且 pool1 到期数 ≥ 一组时，临时改为 55%/15%/30% 或 ≥两组时 70%/10%/20%，到期词在 pool1 桶内优先。
3. **复习债清偿队列**：对 `isPool2ReviewDue` 的词计算紧急度 `urgency = 0.6×(逾期时长/本档冷却) + 0.4×(lapses/max(1,reviewCount))`，降序取前 **`dailyDebtCap`（默认 60）** 词为今日清偿清单；余量记 `deferredCount`，**不得**因首页一键开组绕过上限。
4. **专项模式**：`pool1|pool2|pool3` 行为同 v1.0.6；Pool2 全冷却轻提示文案可泛化为「当前全部待加强词均在冷却中」。

#### 2.2.4 有效命中、拼写门禁与星标

1. **有效命中（isFastValid）**：非重测、未用提示、`elapsedMs ≤ thresholdMs`、且 Pool2 第二次命中已过本档阶梯冷却；未满足冷却 → `isCooldownBlocked`（UI 可仍展示阶梯剩余时间）。
2. **拼写毕业门禁**（Pool2→Pool1）：常规 4 选 1 产出 `justGraduated=true` 后进入轻量挖空拼写（首尾字母固定，2–4 空）；`pass` → `confirmPool1Graduation`（`pool=1, validHits=2, step=3`，首次抽检间隔 30 天）；`fail`/`skip` → `settleSpellingGate` 回退 Pool2 巩固（`validHits=1`，**0.6×** 当前 step 冷却），不记真实掌握增量。**重测无提示快答**仍可 `promotedToPool1` 直晋（绕开门禁，与 v1.0.7 重测豁免一致）。
3. **星标、记错了回滚、左滑掌握/撤回、慢答双次软增量**：沿用 v1.0.6–v1.0.7 边界（§3.2–§3.3、ARBITRATION）。

### 2.3 本地存储根对象与 v1.0.7 迁移（【v1.0.8 修订】）

- 存储键：`vocab.progress.v1`（`schemaVersion` 仍为 **1**；字段扩展靠可选属性 + 运行时 `normalizeLegacyProgress`，不升 schemaVersion）。
- 根对象（各端整体读写）：
  - **progress 稀疏存储**（沿用 v1.0.6）：仅持久化交互过的词；无记录 = Pool3/0/2。左滑新建掌握后撤回须删条目不留下 pool1 墓碑。
  - **双时间戳隔离**（沿用 v1.0.6）：冲突判定仅看 `progressUpdatedAt`。
  - **v1.0.7 → v1.0.8 进度迁移**（导入/启动只读，写回时带齐缺省字段）：
    - 缺 `step`/`fastStreak`：`pool=1 && validHits=2` → `step=4, fastStreak=2`；`pool=2 && validHits=1` → `step=0, fastStreak=1`；其余 → `0/0`。
    - 缺 `lapses` → `0`；缺 `lastPracticedAt` → 读侧回退 `lastValidHitAt`。
    - 旧版「30 分钟冷却」进度：`pool=2, validHits=1` 在首次 v1.0.8 载入时 **不 retroactive 改 step**，仅保证 `step` 合法域 `[0,4]`；新作答按阶梯规则前进。
  - **TimingTelemetry** 不进 `StorageRoot`，见 §6.4。

```ts
export interface StorageRoot {
  schemaVersion: 1;
  progressUpdatedAt: number; // 【v1.0.6 修订】仅 progress 变更时更新，作为云端冲突"新者胜"唯一依据
  settingsUpdatedAt: number; // 【v1.0.6 新增】仅 settings 变更时更新，不触发进度覆盖
  deviceId: string;          // 本设备 UUID（首次启动生成并持久化）
  progress: WordProgress[];  // 【v1.0.6 明确】稀疏存储：仅持久化交互过的词，未出现词默认属 Pool 3
  settings: {
    deckId: string;
    groupSize: number;         // 【2027-01-02 二次拍板（A）】10/20/30 预设或自定义整数（域 5–100）
    pauseMs: 1000 | 1500 | 2200 | 3000;
    playRepeat: 1 | 2 | 3;
    showIpa: boolean;
    showMeaning: boolean;
    phoneticsPassed: boolean; // 【v1.0.6 新增】音标前置课堂通关状态
  };
}
```

---

## 3. 五大核心视图交互规格

### 3.1 视图一：极简首页（screen-home）（【v1.0.7 重写】）

- 底部 tabBar（【v1.0.7 新增，应用壳级】）：
  - 仅两个入口：学习（书形线性图标，默认页）| 段位（奖杯或柱状图线性图标）。
  - 黑白灰：当前 tab 纯黑图标 + 黑字，非当前 #9CA3AF；无红点、无徽标、无动效。
  - tabBar 仅在 screen-home 与 screen-rank 显示；进入列表 / 4 选 1 / 结算 / 音标课堂等心流页时整条隐藏，保持全屏沉浸。
  - 切 tab 为壳层路由切换，同一时间只显示一屏（延续原型单页多 view 模式）。
- 顶栏：
  - 左侧：词书选择器（默认 100词闪电挑战包；CET-4/CET-6 占位「即将推出」，禁止写死 CET-4 名称与词数）。
  - 右侧：音标课堂胶囊（settings.phoneticsPassed === true 时显示「✓ 音标已通关」实心黑底白字标；未通关为白底黑字描边「音标课堂」）+ 极简 ⚙ 图标按钮（承接 §6.1 JSON 备份导出/导入、§6.2 WebDAV 云同步配置与手动推拉，以及音标课堂重置/重进入口）。
- 里程碑主卡片：
  - 标题「已掌握词汇量」+ 右侧灰字「{词书名} · 掌握率 {M ÷ 词书总词数，百分比}」。
  - 大字等宽数字 M / 词书总词数（M 来自 core countMastered，禁止写死）。
  - 纯色胶囊进度条（#EFEFEF 轨道 + #141414 填充），禁止滑块圆点与装饰刻度。
  - 动态百词标尺刻度（0 — 100 — 200 — 300）保留（【v1.0.7 拍板】），每突破 100 词自动点亮满百黑底横幅；标尺旁可叠加掌握率小字。
- 主卡底部双列入口（细分隔线下方，竖分隔线分列）：
  - 左列：全部词库 {totalCount}，副行「冷却中 {Pool 2 未过 30 分钟冷却数}」→ 点击进入列表页全量浏览态。
  - 右列：★ 星标词汇 {isStarred 计数}，副行「专练与筛选」→ 点击进入列表页星标筛选浏览态（【v1.0.7 冻结】仅浏览与领读，不抽组、不扩 scheduler mode；星标数为 0 时整列灰态）。
- 主按钮与配置弹层（【2027-01-02 三次拍板：首页极简化】）：
  - 首页不再常驻配置区与继续横幅；全宽 58px 实心黑单按钮承载全部状态：
    - 存在进行中本组/复测检查点（§6.3）且 deckId 匹配 → 按钮显示恢复文案（「继续列表 · 剩 {N} 词」/「继续复测 · 剩 {N} 词」/「继续学习 · 第 x/y 词」），点击按快照恢复进入列表页并定位游标，不重新抽组、不重置游标、不弹配置层。
    - 无进行中本组 → 按钮「开始学习」，点击弹出「本轮学习配置」底部弹层。
  - 配置弹层内容：副文案（推荐配比 = 「智能配比构成：可复习 {X} · 新词 {Y} · 已会抽查 {Z}」；专项模式 = 「专项突破 · 仅取该池就绪词」）+ 2×2 宫格（推荐配比黑底白字 / 待加强 / 陌生词 / 保级抽检，徽标标注池标识 1/2、0/2、抽查，选中徽标变「✓ 已选」，一律灰底黑字，§1.2）+ 本组容量胶囊（10/20/30/自定义整数 5–100）+ 确认键「开始本组 {N} 词 →」（N = 当前 mode/size 即时调度的实际词数，为 0 时禁用）。预选上次配置（settings 持久化），老用户两击开组。
  - 纯 Pool 2 且全冷却的轻提示移入弹层；专项模式冷却词仍可入组练手（v1.0.6 语义不变）。确认后调 scheduler 生成本组、写 §6.3 快照、进入列表路由。

### 3.2 视图二：扫读与静谧跟读清单（screen-list）

- 顶栏：← 首页、当前组词数标题、右上角实时 已掌握 XX。
- 单行 5 键控制条：
  1. ▶ 领读 / ❚❚ 暂停：自动从上至下逐词跟读。
  2. 连读 1x/2x/3x：默认 2x，切换单词重复播音次数。
  3. 停顿 1.0s/1.5s/2.2s/3.0s：默认 1.5s，循环调节留给用户开口跟读的空白间隔（长词自动按词长追加 +80ms/字母 缓冲）。
  4. 音标：全局显隐音标（隐藏时显示浅灰占位块，点按单行可单独揭开）。
  5. 释义：全局显隐中文释义（隐藏时显示黑底 点击查看 遮罩，点按单行可独立切换）。
- 零动效静谧视觉引导：
  - 当前跟读词通过整行静谧底色切换（播音阶段 #ECEEF2，开口停顿阶段 #F5F6F8）+ 左侧 3px 纯黑竖线 + 音节圆点切分与重音加粗锁定视线，下方自动展开 💡 记忆秘诀。
- 对称左右手势交互（屏蔽屏幕左边缘 28px 内触摸以保护系统返回手势）：
  - 左滑 ≥ 64px：判定"已彻底掌握"，真实掌握总量 +1，该行滑出并立即从候补池补入 1 个新词维持满额；底部弹出 2.8s 黑色 撤回 条。首次滑动后自动隐藏顶部手势提示条。
    - 撤回队列长度守恒（【v1.0.6 明确】）：用户在 2.8s 内点击 撤回 时，除回退该词的掌握状态与计数外，必须同步移除刚从候补池补入的那 1 个词并将原词插回原位，确保本组待测词数严格维持 10 或 20 词，避免结算基数漂移。
  - 右滑 ≥ 64px：切换 ★ 重点标记（isStarred），常驻展开 💡 记忆秘诀，且 4 选 1 验收时自动要求连续通过 2 次。

### 3.3 视图三：4 选 1 两拍语义加强验收台（screen-quiz）

- 顶部：3px 细进度条 + 当前序号 / 总题数 + 右侧模式切换（节奏: 逐词加强 / 节奏: 极速连刷）。
- 上半区（41% 高度）：居中展示大号英文单词（第二拍自动拆分为音节圆点 + 重音加粗形式）、音标（第一拍默认隐藏，点 看音标 揭开并记为使用提示）与 重播 按钮。
- 下半区（59% 高度）：
  - 第一拍（作答态）：2×2 高对比黑框选项网格 + 底部 不认识 / 看提示 按钮。
  - 第二拍（加强态）：选项网格收起，垂直居中展示紧凑型语义反馈卡片：
    - 命中态（state-hit）：浅薄荷绿底 #F0FDF4 + 1.5px 翠绿框 #16A34A + ✓ 已命中 胶囊 + 晋升状态说明 + 22px 加粗正确释义 + 💡 秘诀；底部并排 记错了（32% 宽）与 下一词 →（68% 宽）。
      - **拼写门禁态（【v1.0.8】）**：当 `justGraduated===true` 时，反馈行文案「答对 · 请拼写确认掌握」，下一拍切入 `SpellingGatePanel`（挖空 + 字母候选）；提供 **跳过**（等同 `skip` 回退巩固）与提交；通过后增量掌握 +1，失败/跳过不增加掌握量。
      - 时间戳回滚规则（【v1.0.6 明确】）：点击 记错了 须还原命中前 `lastValidHitAt` / `step` / `fastStreak` 快照（不得保留刚写入的 now），避免下一档阶梯冷却误判。
    - 选错 / 不认识态（state-miss）：绯红浅粉底 #FEF2F2 + 1.5px 警示红框 #DC2626 + 220ms 横向微震动 + ✕ 选错了 · 本组重测 胶囊 + 红色删除线误选项对照（✕ 误选：...）+ 22px 加粗正确释义 + 💡 秘诀；底部全宽 下一词 →。

### 3.4 视图四：极简数据战报结算卡（screen-summary）

- 设计原则：零烟花动效、零鸡汤文案，纯黑白数据收口。
- 核心数据行：
  1. 本轮新入库（突破 2/2）：+X 词（若突破百词节点，顶部显示纯黑边框里程碑提示条）
  2. 进入跨轮巩固（1/2）：Y 词
  3. 重点攻坚标记（★）：Z 词
  4. 当前已掌握真实词汇量：N 词
- 底部动作：
  - 主按钮（58px 实心黑底）：再来一组 10 词 →（自动从候补池抽取下一组，无缝进入心流连刷）。
  - 次动作（文字链）：返回首页。

### 3.5 视图五：音标前置课堂（screen-phonetics）

- 为零基础用户提供 48 国际音标表（12 单元音 + 8 双元音 + 28 辅音，点击发音并展示发音要领与 3 个含目标字母加粗下划线的例词）与 2 题通关检验（1 题听音辨标 + 1 题看标辨词；答对 2 题后写入 settings.phoneticsPassed = true）。
- 音标表支持分类筛选与 **领读**（连读次数、停顿与背单词列表同源 settings）：顶栏 **▶ 领读** / 进行中 **■ 领读中**；**不出现「停止」「暂停」文案**，结束领读仍点同一主钮区域。
- 音标课堂跟读遵守 §1 零跳动声波动效：大卡音标区、例词区、格表在领读中禁止高亮跳变、底边进度动画或波纹类动效；仅用当前音标格的静态选中态引导视线。
- 顶部提供显眼直通车：跳过音标，直接背词 →，有基础用户一键直达背词。

### 3.6 视图六：段位（screen-rank）（【v1.0.7 新增】）

- 定位：真实掌握量的百词分档纯数据页（§1.1 解法 4）；§1.1 反游戏化与 §1.2 黑白灰红线同样适用于本页。
- 段位定义：段位序号 = floor(countMastered ÷ 100) + 1（M=0 → 第 1 段，M=100 → 第 2 段，依此累加，每破百升一段）；文案仅用「第 {N} 段」，禁止奖牌、段位昵称、颜色分级。
- 页面内容（全部来自 core 只读导出，不新增任何写路径）：
  1. 大字「第 {N} 段」+ 副行「距下一段还差 {100 − M mod 100} 词」（恰好破百的瞬间显示「已解锁第 {N+1} 段」，样式复用满百黑底横幅，静态展示）。
  2. 真实掌握量 M / 词书总词数 + 百词标尺（复用首页主卡组件）。
  3. 词池分布：待加强（1/2）{N2} · 陌生（0/2）{N3} · 保级抽检 {N1}（当前词书计数）。
  4. 星标词汇 {count} · 冷却中 {count}。
- 禁止：勋章图形、彩带/烟花、连续打卡天数、排行榜、比较性或鼓励性文案、任何动效。

---

## 4. 真机离线与音频缓存工程架构（Uni-app 落地规范）

为严格控制安装包体积与首启体验（并兼容后续微信小程序主包 2MB 体积上限），采用冷热分层 + 按组落盘音频策略：

1. 音频文件命名规范（【v1.0.6 新增】）：
   - 无论首包内置还是远程 CDN 音频，统一采用 {wordId}_{hash6}.mp3（如 cet4_0128_a9f3c2.mp3，hash6 为音频内容 MD5 前 6 位）。
   - 该规则同时实现同形异义词隔离（如 record 名词与动词重音不同）与自动缓存穿透（后续用 §5.4 方案 B 精修替换方案 A 音频时，无需写额外缓存失效清理逻辑，App 端自动拉取新文件）。
2. 首包内置热词（约 350KB~500KB）：
   - 仅将"100 词闪电体验包"的美音（由 §5.4 神经 TTS 合成，重点体验词由方案 B 精修）裁剪为 16~24kbps / 22.05kHz 单声道 MP3（每词约 3.5~5KB），随安装包打入 static/audio/builtin/，确保首次冷启动断网即可零延迟播放。
3. 扩展词库按组静默预取（每组 10~20 词仅 35KB~100KB）：
   - 用户在首页点击 开始本组 N 词 → 进入列表页时，音频适配器在后台并发拉取本组单词的远程 CDN 音频文件（全量词库音频由 §5 管线离线合成后上传 CDN）。
   - 持久化落盘：
     - Android App 端（首发）：uni.downloadFile 落盘至应用私有目录（plus.io 的 _doc/audio_cache/）；
     - 微信小程序端：通过 uni.downloadFile + wx.getFileSystemManager().saveFile 存入 wx.env.USER_DATA_PATH/audio_cache/；
     - H5 端：通过 fetch 写入 Cache Storage / IndexedDB。
4. 播放器实例管理与兜底链（【v1.0.6 补充】）：
   - 单例音频上下文：Android App 端音频适配器必须维护全局单例 InnerAudioContext。在 screen-list 连续领读 1x/2x/3x 时，切词仅执行 stop() 并替换 src（严禁每词重建/销毁实例），消除 200~400ms 启播延迟与音频焦点抖动；同时在播放当前词期间预解析下一词的本地落盘路径。
   - 播放兜底链（Fallback Chain）：本地文件缓存 -> 首包内置目录 -> 远程 CDN 直链 -> 系统 TTS 兜底（H5 端可用；Android App 端视 WebView 能力可选启用；小程序端止步于 CDN），确保任何极端弱网环境下永不报错卡死。

---

## 5. 词库生产管线

### 5.1 首发词书规划

- 体验包：100词闪电挑战包——从四级词表按 ECDICT 的 BNC/COCA 词频字段取最高频 100 词。
- 正式词书：CET-4 核心词书（约 4500 词）与 CET-6 核心词书（约 6000 词，含四级去重后增量），全部进入本管线生产。

### 5.2 数据源与字段来源（全部开源/可商用）

| 字段 | 来源 | 说明 |
|---|---|---|
| 词表 | ECDICT 的 tag 字段（cet4 / cet6） | skywind3000/ECDICT，MIT 协议，允许再分发 |
| ipa / meaning | ECDICT phonetics(US) / translation | meaning 由大模型精简为核心释义（词性 + ≤10字） |
| syllables / stressIndex | CMUdict ARPAbet 重音标记（0/1/2 数字后缀）推导 | pyphen 连字库兜底，无法判定时人工抽检修正 |
| mnemonic / distractors | 大模型批量生成，严格 JSON schema 输出 | 秘诀 ≤25 字（词根词缀/形近对比/场景联想）；【v1.0.6 补充】干扰项须与 meaning 保持相同词性前缀（防纯靠词性排除盲选） |
| thresholdMs | §2.2 公式自动烘焙进数据 | — |
| 音频 | 神经 TTS 离线批量合成美音 | 命名 {wordId}_{hash6}.mp3，见 §5.4 方案对比与推荐组合 |

### 5.3 流水线五步

1. 清洗对齐：拉取 ECDICT 全量 CSV，按 cet4/cet6 标签抽出词单，与 CMUdict 按 lemma 对齐。
2. 音节/重音推导：ARPAbet 音节切分 + 主重音下标计算，pyphen 兜底，产出 syllables[] 与 stressIndex。
3. AI 批量生成：以 100 词/批投喂大模型，严格按 schema 一次性产出 meaning/mnemonic/distractors 的 JSON（Prompt 强制约束 distractors 与 meaning 词性前缀一致，同词性词不足时方允许跨词性补足），失败条目自动重试。
4. 质检关卡：脚本自动校验（必填字段齐全、秘诀 ≤25 字、stressIndex 落在音节数范围内、干扰项与正确答案查重及词性前缀对齐校验、IPA 格式合法）+ 人工抽检 ≥5% 不合格率 <2% 方可通过。
5. 打包发布：产出 pack_{deck}.json + {wordId}_{hash6}.mp3 音频目录（24kbps 单声道 MP3），100 词体验包打入安装包，全量包上传 CDN 并生成 audioUrl。

### 5.4 音频合成通道选型（四方案对比）

| 方案 | 内容 | 理由 / 优点 | 代价 / 风险 | 定位 |
|---|---|---|---|---|
| A 本地神经 TTS 全量合成（推荐） | KokoroTTS-82M（Apache-2.0）本地批量合成全词库，ffmpeg 统一转码 24kbps/22.05kHz 单声道 MP3 | 零边际成本，1 万词与 1 词同价；可无限次重跑，词库迭代不再花钱；全库单一声线、听感统一；不依赖任何第三方服务可用性（吸取 edge-tts 断供教训）；协议可商用 | 音质属开源第一梯队，略逊顶级商用与真人；需一次性本地部署（CPU 可跑，全量约 1 万词合成耗时数十分钟级） | v1 全量生产主力 |
| B 付费云端 TTS API | 豆包语音合成 2.0 / Azure Speech Neural，按字符计费 | 音质与韵律最自然；有 SLA 与并发保障；多音色可选 | 全量约 10 万字符，预计几十至一两百元量级；每次词库迭代重复计费；依赖账号与网络；Azure 国内访问需中转 | 100 词体验包精修 + A 方案不合格词条补刀 |
| C 混合路线：真人 + 神经 | 高频 Top 500 真人录音，其余神经合成 | 用户感知最强的前 500 词获得真人质感，收益最大化；成本集中在少数词 | 录音外包、质控与周期成本；两套声线混播需精细匹配；不适合 v1 节奏 | 词条与用户量收敛后的远期路线 |
| D 排除项与运行时兜底 | edge-tts：排除；设备系统 TTS：仅播放兜底链末级 | edge-tts 无 SLA 且已大范围 403 断供，不作任何生产环节依赖；系统 TTS 免流量可救急 | 系统发音机械、节奏不可控，不作生产源 | 兜底 |

- 推荐组合：v1 = A（全量生产）+ B（100 词体验包精修与补刀，预算控制在几十元内）；C 列入远期路线图。理由：当前目标是快速交付安卓 APP 全量离线可用——A 零成本、零外部依赖、最快达成；B 用小额预算买下用户"第一耳"的质感；C 的成本结构在 v1 不成立。
- 版权注记：ECDICT（MIT）与 CMUdict（BSD 类）许可允许再分发与商用；KokoroTTS 模型及生成音频遵循 Apache-2.0；付费 TTS 商用前核对对应服务条款。

---

## 6. 数据持久化与同步契约

### 6.1 备份导出/导入（v1 必做，契约级）

- 导出：将 §2.3 根对象原样序列化为 vocab-backup-{YYYYMMDD}.json 文件，用户可保存到微信/网盘/本机。
- 导入：严格按 schema 校验（schemaVersion、字段完整性、词书合法性）后整体替换本地进度，替换前自动生成一份本地快照防误操作。
- 覆盖场景：换手机首日恢复、本地存储异常后的保险、H5 与 App 之间的手动迁移。

### 6.2 WebDAV 云同步（当前版本实现，【v1.0.6 加固】）

- 结论：已拍板——WebDAV 同步随平台适配层（src/adapters/sync）同期实现，入口置于首页顶栏 ⚙ 设置抽屉。
- 端能力矩阵：
  - Android App 端（首发）：uni.request 走原生网络层，无 CORS 限制，直连 WebDAV 完全可行；主推端。
  - 微信小程序端（后续里程碑）：同样无 CORS 限制，直连可行；坚果云免费版限频 600 次/30 分钟，本方案每结算轮 1 次同步的量级余量充足。
  - H5 端（开发调试与轻量使用）：坚果云 WebDAV 不返回 CORS 头，浏览器直连被拦（实证）；H5 端同步降级为 §6.1 备份文件导入/导出；远期可经自建中转或 Alist（支持 CORS）解锁。
- 技术策略：
  1. 凭据：用户在设置页填入 WebDAV 地址（默认 https://dav.jianguoyun.com/dav/ ）、账号邮箱与应用密码；凭据仅存本地独立存储键（不写入 StorageRoot，防止导出备份文件时泄露密码）。
  2. 远端目录（【v1.0.6 修订】）：统一使用纯 ASCII 路径避免不同服务端（坚果云/Alist/群晖）与原生网络层的 UTF-8 编码兼容差异。首次配置时 MKCOL 创建 /minimalist-vocab/ 目录（HTTP 返回 201 创建成功或 405 目录已存在均视作成功），进度文件固定为 /minimalist-vocab/progress.json。
  3. 推拉：整包推拉（不做词级 merge）；PUT 上传 §2.3 根对象、GET 下载远端，均带 Basic Auth 头。
  4. 冲突判定（【v1.0.6 修订】）：严格按根对象 progressUpdatedAt 新者胜（不比较 settingsUpdatedAt）；执行云端覆盖本地前弹三选确认（用云端 / 用本地 / 取消），替换前自动生成本地快照。
  5. 同步节奏与防盲覆盖校验（【v1.0.6 加固】）：
     - 本地额外持久化 lastSyncedRemoteUpdatedAt（记录本设备最近一次成功推/拉对齐时的远端 progressUpdatedAt）。
     - 每次结算卡收口后触发自动同步：先执行前置检查（GET 远端 progress.json），若发现远端 progressUpdatedAt > lastSyncedRemoteUpdatedAt 且本地亦有未同步变更（local.progressUpdatedAt > lastSyncedRemoteUpdatedAt），立即阻断静默 PUT 并弹出三选确认弹窗，防止跨设备未先拉取即刷题导致的静默覆盖；否则静默 PUT 推送（网络失败静默重试 ≤2 次），成功后刷新 lastSyncedRemoteUpdatedAt。
     - 设置页同步提供手动 立即推送、立即拉取 与 导出/导入备份 入口。
- S3 轻后端账号同步：维持后置，触发条件后再议（如用户量 >1 万或多设备为强需求）。

### 6.4 耗时遥测稀疏存储（【v1.0.8 新增】）

- 独立存储键 `vocab.timingTelemetry.v1`（不进 `StorageRoot.progress`，可与进度一并导出备份 JSON 的伴生对象）。
- 结构：`{ schemaVersion: 1, updatedAt, global: TimingTelemetry }`；`global.count===0` 时可不写字面量以减小写盘。
- 写入：每次构成 `isFastValid` 的作答后 `pushNormalizedSample`；离群样本（≤200ms 或 >8500ms）丢弃。
- 同步：默认同 §6.1 备份导出可选携带；WebDAV 整包推拉以 `progress.json` 为主，遥测丢失不阻断进度同步，丢失后阈値回退冷启动 3600ms。

### 6.3 进行中本组持久化（【v1.0.7 新增】）

- 独立存储键 `vocab.activeGroup.v1`，独立于 StorageRoot（对齐 §6.2 凭据独立键先例）；schemaVersion 迁移不涉及本键，StorageRoot schema 零变更。
- 内容结构：`{ deckId, mode, groupSize, wordIds: string[], listCursor: number, updatedAt }`。wordIds 为离开时组内实际待测词序（含已补入词、不含已左滑掌握移除词）；listCursor 为列表当前行下标（0-based）。
- 写入时机：点击「开始本组」生成组时写入；列表页 onHide / 返回首页 / 切 tab 时写入快照（游标变更不逐帧写）；结算收口或点击「开始本组」重抽时清除。
- 恢复：「继续学习」按快照重建本组并定位列表游标；4 选 1 作答进度不持久化，恢复后从列表游标处重新发起验收。
- 边界：本键不参与 §6.2 WebDAV 同步与 §6.1 备份导出（单机心流态，跨设备恢复不定义）；导入备份、WebDAV 覆盖本地或 deckId 与当前词书不一致时视为无效并清除。
- 词级进度不受本键影响：所有升降级/掌握量仍按 §2.3 即时持久化，释放未完成组不丢失任何学习进度。

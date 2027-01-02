# 冲突裁决与冻结补丁（执行 AI 必读）

本文件把 SPEC v1.0.7、原型 `v10.html` 以及原型未覆盖的工程空洞一次性钉死。任何执行 Prompt 的 AI **不得自行改写**下列裁决；若发现新冲突，记录到 `docs/HANDOFF.md` 的「未决问题」，禁止静默发挥。

## A. 双源优先级

1. **算法 / 存储 / 同步 / 音频工程 / 词库 schema**：以 SPEC v1.0.7 为准。
2. **布局、间距、文案、手势阈值、颜色、圆角、字号**：以 `v10.html` 为准；【v1.0.7】首页与段位页布局以 SPEC §3.1 / §3.6 为准（覆盖原型），其余屏仍以 v10.html 为准。
3. SPEC 明确修订的视图（首页 ⚙、撤回守恒、记错了时间戳、冷却抽词）覆盖原型。
4. 原型有、SPEC 未写的交互（极速连刷、键盘快捷键、释义点按隐藏、星标展开秘诀）保留，但不得破坏 SPEC 计分。

## B. 原型与 SPEC 已识别冲突（按本表执行）

| ID | 原型行为 | 冻结执行 |
|---|---|---|
| C01 | 首页无 ⚙ | 按 SPEC §3.1 补 ⚙ |
| C02 | 首页池计数来自当前 10 词 | 改为候补池/词书就绪词数；默认配比池展示本组将抽配额 |
| C03 | 词池筛选只 filter 当前组 | 点击「开始本组」时按 SPEC §2.2 从全词书调度抽组 |
| C04 | Pool 1 词 `validHits: 0` | Pool 1 必须 `validHits === 2`；真实掌握量 = 当前词书中 pool===1 的词数 |
| C05 | 掌握量写死 97 | 禁止写死；新用户从 0 起算 |
| C06 | 冷却用布尔 `inCooldown` | 一律用 `now - lastValidHitAt >= 30min`；`validHits !== 1` 时冷却不生效 |
| C07 | 音频用 speechSynthesis + 正弦哔声 | 生产路径用 mp3 兜底链；哔声仅允许作为无音频时的极弱占位，且禁止声波动效 |
| C08 | `adapt` 干扰项含 `adj. 熟练的` | 生产数据必须同词性前缀；开发 mock 也必须改掉 |
| C09 | 星标 Pool 1 词会降到 Pool 2 | **不降级**。星标只改 `isStarred`，不改 pool/validHits |
| C10 | 「跳过音标」写入 `phoneticsPassed=true` | 跳过 **不** 写通关；仅 2 题全对才 `phoneticsPassed=true`。设置抽屉可重置该标志 |
| C11 | 结算「进入跨轮巩固」统计本组当前 pool===2 | 改为本轮产生的：作答后 `validHits===1 && pool===2` 的去重词数 |
| C12 | 「再来一组」用残余拼接 | 必须重新走 SPEC §2.2 调度器抽下一组 |
| C13 | 首页点 20 词立刻扩当前 mock deck | 只改 `settings.groupSize`；真正抽组发生在「开始本组」 |
| C14 | 无持久化 | 每次 progress/settings 变更立即写入稀疏 StorageRoot |
| C15 | 原型无底部 tabBar | 【v1.0.7 拍板】新增双 tab 壳（学习/段位）：黑白灰、无红点徽标动效，仅首页与段位页显示，心流页隐藏 |
| C16 | 设计稿首页为平滑掌握率进度条 | 保留百词标尺与满百黑底横幅，仅叠加掌握率小字（v1.0.7 拍板） |
| C17 | 设计稿含 mint/amber/blue 彩色徽章 | 一律回退黑白灰；「音标已通关」= 实心黑标（对齐 §1.2 红线 3） |
| C18 | 设计稿词数胶囊含 30/35 词 | 【2027-01-02 二次拍板（A）】采纳 30 档与自定义档对齐真机现状：10/20/30/自定义整数（域 5–100），35 并入自定义；groupSize schema 放宽为整数域 |
| C19 | 首页常驻配置区与继续横幅（v1.0.7 初版结构） | 【2027-01-02 三次拍板】首页极简化：单按钮状态机（有未完成本组=恢复直通不弹层；否则「开始学习」→ 配置弹层 → 确认抽组）；横幅删除；宫格与容量档整体移入底部弹层（与 DeckPickerSheet 同骨架） |

## C. SPEC 未写清、本次冻结的工程规则

1. **真实掌握量**：`count(progress where pool===1)`，再加「未出现在 progress、但被左滑掌握」不可能发生，因为左滑必写入 progress。未交互词默认 Pool 3，不计入掌握量。
2. **左滑掌握**：`pool=1, validHits=2, isMasteredManual=true`。若该词原本已是 Pool 1，掌握量不变、不补词。
3. **候补补词**：从「当前词书中、不在本组、且按当前筛选模式仍合法」的就绪词里，走与本组相同的调度优先级取 1 词。默认配比下不得补入冷却中的 Pool 2。
4. **慢速/看提示后答对**：`isCorrect=true, isFastValid=false`，不增加 validHits，不改 pool（Pool 3 保持 0/2），不重测（星标词仍按星标规则追加一次）。反馈文案用原型：「提取偏慢 · 留待巩固」。
5. **首次作答答错/不认识**：重测入队尾。Pool 1 按 SPEC 降到 Pool 2 且 validHits=1、掌握量 -1。Pool 2/3 不因答错而改 validHits（保持原值）。
6. **冷却提示**：仅当本次本可构成有效命中、但 `validHits===1` 且未过 30 分钟。默认配比下这类词不应出现在组内；若专项 Pool 2 因规则放行冷却词，才允许出现该提示。
7. **专项 Pool 2**：冷却词 **允许** 进入专项队列（否则全冷却时无题可做），但有效命中仍受 30 分钟约束。全冷却时首页轻提示，且仍允许开始（用户可练手，只是不计次）。若产品要禁止开始，需用户另拍板；默认允许开始。
8. **停顿缓冲**：原型为 `pauseMs + max(0, word.length - 6) * 80`。SPEC 写「+80ms/字母」。冻结采用原型公式，避免短词停顿被过度拉长。
9. **thresholdMs**：`min(5400, 3600 + max(0, word.length - 5) * 180)`，length 按英文字母数。
10. **凭据与同步水位**：`lastSyncedRemoteUpdatedAt`、WebDAV 账号密码、本地快照，全部使用独立存储键，禁止写入 StorageRoot。
11. **deviceId**：首次启动生成 UUID，写入 StorageRoot；之后每条新 progress.deviceId 用本机 ID。
12. **默认设置**：`deckId=challenge_100, groupSize=10, pauseMs=1500, playRepeat=2, showIpa=true, showMeaning=true, phoneticsPassed=false`。
13. **H5 桌面壳**：宽度 ≥501px 时复刻原型 375×812 手机壳，便于对照验收；真机全屏。
14. **键盘快捷键**：仅 H5。列表：Space 播音、L 领读、←/X 掌握、→/S 星标、Z 撤回。验收：1-4 选项、Space 重播/下一词、Enter 下一词、Z 记错了。
15. **词书未就绪**：CET-4/6 在 v1 首发可先占位「即将推出」，但选择器 UI 必须按原型做出三项；100 词包必须可完整跑通。
16. **音频未就绪**：100 词包允许先用系统 TTS 兜底跑通五屏；上架前必须换成 `{wordId}_{hash6}.mp3`。
17. **极速连刷**：答对 340ms 后直接下一词，不展示第二拍；计分规则与逐词加强完全相同。答错仍进入第二拍红卡。
18. **释义遮罩**：全局显示时，点某一行释义则改为「仅该行隐藏、其余保持显示」（对齐原型）；全局隐藏时，点某一行则仅揭开该行。
19. **跟读当前行**：即使全局隐藏音标，当前跟读行仍显示音标（对齐原型）。
20. **UI 与 core 边界**：Vue 页面禁止手写升降级、抽词、冷却、稀疏存储。只调用 `src/core` 导出函数。
21. **段位**：段位序号 = floor(countMastered/100)+1，纯数据分档；段位页数据全部来自 core 只读导出，禁止勋章/连击/排行榜/动效。
22. **activeGroup**：`vocab.activeGroup.v1` 按 SPEC §6.3 写入/清除/恢复；独立键，不参与 WebDAV 同步与备份导出；deckId 不匹配即清除；主按钮重抽直接释放旧组，不弹确认。
23. **首页双列入口落点**：「全部词库」= 列表页全量浏览态（`mode=browse-all`）；「星标词汇」= 列表页星标筛选浏览态（`mode=browse-starred`，不抽组、不扩 scheduler mode）；星标为 0 时入口置灰但仍可点击，空态页由 P06 承接。

## D. 目录冻结

```
minimalist-vocab/
  docs/SPEC-v1.0.7.md
  docs/ARBITRATION.md
  docs/HANDOFF.md
  prototype/v10.html
  src/core/                 # 纯 TS，禁止 import uni / vue / plus
  src/adapters/storage/
  src/adapters/audio/
  src/adapters/sync/
  src/adapters/deck/
  src/pages/                # 五屏 + 设置抽屉
  src/components/
  src/styles/tokens.css
  static/data/pack_challenge_100.json
  static/audio/builtin/
  pipeline/                 # 词库与音频离线生产，不打进 App 运行时
  tests/core/
```

## E. 每个执行 Prompt 结束时必须更新 `docs/HANDOFF.md`

至少包含：完成项、关键文件、如何验证、已知缺口、下一手建议入口。

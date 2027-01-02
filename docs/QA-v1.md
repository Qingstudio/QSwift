# QA v1 · P10 全链路集成验收

验收环境：`/Users/san/minimalist-vocab`，`npm run dev:h5`（`http://localhost:5174`）+ `npm test` + `npm run build:h5`。对照原型：`prototype/v10.html`。裁决：`docs/ARBITRATION.md`。

日期：2027-01-01

## 用户路径

| # | 路径 | 结果 | 证据 / 说明 |
|---|---|---|---|
| 1 | 冷启动 → 首页掌握量 **0 / 100** | **PASS** | H5 空 `localStorage`：`已入库… 0 / 100 词`，进度尺 0%，无黑底里程碑 |
| 2 | 跳过音标 → 仍显示「**音标课堂**」 | **PASS** | `#/pages/phonetics/phonetics` 点「跳过音标」→ 顶栏仍为描边「音标课堂」（未写 `phoneticsPassed`） |
| 3 | 开始 10 词 → 列表 **10 行** | **PASS** | 调度后进 `#/pages/list/list`，顶栏「本组 10 词」，可见 10 条释义行 |
| 4 | 领读 2x、改停顿、藏音标、藏释义 | **PASS** | 列表五键条 + 与 `StorageRoot.settings` 同源；改设置仅 `settingsUpdatedAt` 变（`tests/core/storage.test.ts`） |
| 5 | 左滑掌握 → 仍 10 词 → 撤回还原 | **PASS** | `tests/core/session.test.ts` + `tests/integration/p10-closed-loop.test.ts`（组长按 10、掌握 pool=1） |
| 6 | 右滑星标 → 验收需**两次答对** | **PASS** | `tests/integration/p10-closed-loop.test.ts`（星标首次正确 `requeueInSession`）；P07 手测与 `quizSession` 双次入队 |
| 7 | 4 选 1：快对 / 看音标后对 / 超时对 / 错 / 不认识 / 记错了 | **PASS** | `tests/core/quiz.test.ts`（0→1、冷却、记错了回滚）；慢答与看音标均不计 `isFastValid`（`judgeAnswer`）；UI 第二拍文案走 `quizFeedback` |
| 8 | 结算四行正确 → 再来一组 | **PASS** | `summary.vue` 四行绑定 `quizSession`；再来一组 `scheduleGroup` 重抽（P08 手测清单） |
| 9 | 杀进程重开，进度仍在 | **PASS** | `vocab.progress.v1` 持久化；H5 刷新后掌握量与 progress 条数保持 |
| 10 | 导出备份 → 清存储 → 导入恢复 | **PASS** | ⚙ 导出下载 `vocab-backup-YYYYMMDD.json`（无 webdav 密码）；`tests/integration/p10-closed-loop.test.ts` 导出/导入 roundtrip |
| 11 | 首页 ⚙ 打开**全部**设置项 | **PASS** | 抽屉含学习设置、音标、备份、WebDAV 表单与推拉按钮（H5 含 CORS 说明） |

**失败项修复**：无阻断失败；集成阶段修正 `tests/integration/p10-closed-loop.test.ts` 对 `applyProgressChange` 的调用方式（测试编写问题，非产品缺陷）。

## 工程 QA

| 项 | 结果 |
|---|---|
| `src/core` 无 `uni` / `vue` / `plus` | **PASS** |
| 稀疏存储（仅 3 词 ≈ 3 条 progress） | **PASS** · `tests/integration/p10-closed-loop.test.ts` |
| 改设置不改变 `progressUpdatedAt` | **PASS** · `tests/core/storage.test.ts` |
| 单测全绿 | **PASS** · 14 files / 35 tests |
| H5 控制台无未捕获异常 | **PASS** · 首页 / 音标 / 列表 / 设置导出路径 `console.error` 钩住为空 |

## 视觉 QA（v10）

| 项 | 结果 | 备注 |
|---|---|---|
| 375 宽五屏（首页、列表、验收、结算、音标） | **PASS**（对照 P05–P08 手测 + 本轮首页/列表/音标/设置抽检） | 结算/验收以 P07/P08 清单为准 |
| 宽屏手机壳 + 快捷键条 | **PASS** | `DeviceShell` ≥501px → 375×812；见 `docs/screenshots/` 说明（P05） |
| 除验收第二拍外无彩色 | **PASS**（含已批准例外） | 验收第二拍语义色；音标「通关检验」选项快对/错色与原型一致 |
| 无声波、无勋章、无鸡汤 | **PASS** | 仓库检索无波形/勋章类 UI |

## 与原型差异（仅列 ARBITRATION 已批准）

| 裁决 | 差异说明 |
|---|---|
| C01 | 首页顶栏 ⚙ 设置入口 |
| C02 | 池数字为候补 / 本组将抽配额，非当前组内 filter |
| C03–C06、C09–C14 | 调度、掌握量、冷却、持久化、星标不降级等算法侧与原型 mock 不同（执行 SPEC） |
| C07 | 100 词包运行时 **TTS 兜底**，非 mp3；副文案仍写「首包离线音频已就绪」（文案未改，音频路径按 SPEC） |
| C10 | 跳过音标不写通关 |
| C11–C12 | 结算巩固统计口径、再来一组重抽 |
| ARBITRATION §C.13–14 | H5 桌面壳与键盘快捷键 |
| ARBITRATION §C.17–19 | 极速连刷、释义点按、跟读行显音标 |

## 遗留（非 P10 阻断，后续更新见 HANDOFF）

- 真机 WebDAV 推拉需 Android App 手工验收（P09 HANDOFF 步骤）。
- `challenge_100` 已于 P12 补齐 100/100 builtin mp3；CET-4 / CET-6 全量音频待合成上传 CDN。
- 词库已升级为 KyleBing 大纲全量（`cet4_core` 四级高频核心词 2000 / `cet4_full` 四级完整大纲 4539 / `cet6_core` 纯增量 2117 / `cet6_full` 完整大纲 3990，均 `available: true`）。

## 复现命令

```bash
cd /Users/san/minimalist-vocab
npm test
npm run build:h5
npm run dev:h5
```
# P12 · challenge_100 双口音内置音频产线

为 `static/data/pack_challenge_100.json` 批量合成 **Kokoro-82M**（Apache-2.0）美/英音，输出到 `static/audio/builtin/{us|uk}/`，并回写 pack 的 `audioFileUs*` / `audioFileUk*`（同时保留旧 `audioFile` / `audioHash` / `audioUrl` 兼容字段）。`run.sh` 结束时会 rsync 到 `src/static/audio/builtin/` 供 HBuilder 调试。

- **方案 A**：本目录使用 [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) 加载 `hexgrad/Kokoro-82M` 的 ONNX 权重（与 SPEC §5.4 方案 A 一致）。
- **禁止** edge-tts；模型与 ONNX 运行时 **不会** 打进 App，仅 mp3 进入 `static/audio/builtin/`。

## 环境（macOS）

```bash
brew install ffmpeg espeak-ng   # 若尚未安装
```

Python **3.10+**（推荐 Homebrew `python@3.12`）。

## 一条命令全量重跑

在仓库根目录：

```bash
./pipeline/audio/run.sh
```

等价步骤：

```bash
python3.12 -m venv pipeline/audio/.venv
source pipeline/audio/.venv/bin/activate
pip install -r pipeline/audio/requirements.txt
python pipeline/audio/download_models.py    # 首次：约 310MB ONNX + 27MB voices → pipeline/audio/.models/
python pipeline/audio/synth_challenge_100.py --accent all
python pipeline/audio/verify_builtin.py
# 音标课堂 48 音标提示音 + 全部例词（美/英双口音）
python pipeline/audio/synth_phonetics.py --accent all
python pipeline/audio/verify_phonetics.py
npm run validate:pack
npm test
```

> 单独重建音标课堂音频：`npm run synth:phonetics`（或 `bash pipeline/audio/run_phonetics.sh`）。

## 脚本说明

| 文件 | 作用 |
|---|---|
| `run.sh` | 创建 venv、装依赖、执行 challenge_100 全量合成 |
| `run_phonetics.sh` | 重建音标课堂双口音音频 + 校验 + 同步 `src/static` |
| `download_models.py` | 下载 ONNX 与 voices（缓存到 `.models/`，已 gitignore） |
| `synth_challenge_100.py` | 读 pack → 合成 US/UK → ffmpeg 48kbps / 44.1kHz / mono → `{wordId}_{hash6}.mp3` → 回写 pack（`--variant slow` 出原生慢速复听轨） |
| `synth_phonetics.py` | 合成 48 提示音 + 例词双口音（美音 `af_heart` / 英音 `bf_emma`，勿轻改） → `ph_{p\|w}_{slug}_{hash6}.mp3` → 生成 `src/data/phoneticsAudio.ts` |
| `verify_builtin.py` | 校验 100 条美/英字段与磁盘 MD5 一致、无孤儿文件 |
| `verify_phonetics.py` | 校验音标课堂 manifest 覆盖、双口音文件 MD5 与无孤儿文件 |

### 常用参数

```bash
# 默认合成双口音（可显式 --accent all / us / uk）
python pipeline/audio/synth_challenge_100.py --accent all
# 默认音色（统一音色锁，勿改）：美音 af_heart / 英音 bf_emma
python pipeline/audio/synth_challenge_100.py --accent uk --voice-uk bf_emma
python pipeline/audio/synth_challenge_100.py --accent us --voice-us af_heart

# 原生慢速复听轨（Kokoro speed=0.85）：输出 builtin/{us,uk}/slow/，回写 audioFile*Slow
python pipeline/audio/synth_challenge_100.py --accent all --variant slow
python pipeline/audio/synth_challenge_100.py --accent all --variant slow --speed 0.82

# 只重做指定词（失败重试）
python pipeline/audio/synth_challenge_100.py --accent uk --only c100_0007 c100_0050

# 强制覆盖已有产物（会更新 hash 文件名）
python pipeline/audio/synth_challenge_100.py --force

# 断点：按输出目录分别记录 .build_state_*.json；文件存在且 MD5 hash 与文件名一致则 SKIP
```

转码参数：`libmp3lame -b:a 48k -ar 44100 -ac 1`（v1.1 音质升级：由 22.05kHz / 24kbps 提升为 44.1kHz / 48kbps，辅音更清晰；Kokoro 原生 24kHz 输出经 ffmpeg 重采样到 44.1kHz，码率减半损失消失）。慢速轨与常速轨同规格，文件名同样为 `{wordId}_{hash6}.mp3`，靠 `slow/` 子目录区分。

断点状态文件带规格标签（`SPEC_TAG = hz44100_b48k`），规格变更后旧缓存自动失效重合成；慢速轨按 `--variant slow` 独立断点续跑。

## 体积

- challenge_100 常速轨：美音 + 英音约 1.1 MB（48kbps 下每词约 5–7 KB）。
- challenge_100 原生慢速轨：美音 + 英音约 1.3 MB（位于 `static/audio/builtin/{us,uk}/slow/`）。
- 音标课堂：160 项（43 提示音 + 117 例词）× 双口音约 1.9 MB，位于 `static/audio/builtin/{us,uk}/ph_*.mp3`。

全量词包（CET）的原生慢速轨不进首包，走 `dist/releases/` 离线包按需下载；未安装时前端自动用常速音频 0.78× 降速兜底。

## 抽检听感

见 [`SPOT_CHECK.md`](./SPOT_CHECK.md)（≥10 词人工听读记录）。

## App 侧

P04 适配器在词条含 `audioFile` 时走 **builtin → TTS** 链；H5 断网时 `HEAD/GET /static/audio/builtin/...` 命中即可播，不再默认系统 TTS。

---

# Stage 3 · 真人原声增强包 + 全量双轨音频 + Releases / R2 离线分发

第三阶段补齐「真人感 + 极致一致性 + 轻量离线」：仓库本体只保留 `challenge_100` 内置音频（约 800KB），全量双轨音频全部以 `.zip` 离线包形式输出到 `dist/releases/`（已 gitignore），前端按需下载解压进 Cache Storage。

## 1. 真人原声清洗：`clean_human.py`

从 **Wikimedia Commons / Lingua Libre**（CC BY-SA / CC BY / CC0 / Public Domain 等开源协议）按单词 + 口音标签检索母语者录音：

- 口音带标签来源优先级：`En-us-<word>.ogg`（美音）/ `En-uk-<word>.ogg`、`En-gb-<word>.ogg`（英音）→ Lingua Libre 英音方言条目 `LL-Q7979-<speaker>-<word>.wav` → Lingua Libre 通用英语 `LL-Q1860 (eng)-<speaker>-<word>.wav`（仅接受已在 `human_speakers.json` 人工标注口音的录音者，宁缺毋滥）。
- 文件名精确匹配单词（排除 `Government of India` 之类短语），大小写精确匹配优先（区分字母 `A` 与冠词 `a`）。
- 原始音频缓存到 `pipeline/.cache/raw_human/{accent}/`；搜索缓存 `pipeline/.cache/human_search.json`；断点状态 `pipeline/.cache/clean_human_state.json`。

### 四道自动化质检（硬性准入，任一不过即淘汰）

| 步骤 | 规则 | 实现 |
|---|---|---|
| ① 物理指标 | 原始采样率 ≥ 16kHz；裁静音后单词时长 0.25s~2.5s；削波检测（满幅占比 >1% 或连续满幅 ≥8 采样点淘汰） | `ffprobe` + `ffmpeg` PCM + `ffmpeg_qc.py` |
| ② 首尾静音 | `ffmpeg silenceremove` 裁首尾静音，前后各保留 **30ms** 自然余量 | `silence_trim_chain()` |
| ③ EBU R128 | `ffmpeg loudnorm` I=-16 LUFS / TP=-1.5 dBTP / LRA=11 LU；两遍法 + 编码后复测闭环（24kbps 编码会掉 0.5~1 LU），超差自动校准目标；TP 卡死的高波峰因数词先温和压缩再走 loudnorm；仍偏差 >2 LU 则淘汰 | `normalize_to_mp3()` + `encode_loop()` |
| ④ 轻量化规格 | MP3 / 24kbps / 22.05kHz / 单声道 → `human/{us\|uk}/{wordId}_{hash6}.mp3` | `libmp3lame -b:a 24k -ar 22050 -ac 1` |

> 短音节（<0.4s）的 EBU 积分响度在测量窗口内为 -inf，流水线统一在测量/归一化时前后各补 1s 静音（门限自动剔除），归一化后再裁回 30ms 余量，保证「点击即出声 + 响度可测」。

### 用法

```bash
# 20 个 CET-4 核心高频词抽检（美音 + 英音）
python3 pipeline/audio/clean_human.py --limit 20 --out dist/releases      # = npm run audio:human:audit

# 全量（CET-4 核心高频 1800 + CET-6 进阶增量 2117，可中断续跑）
python3 pipeline/audio/clean_human.py --out dist/releases

# 只看某口音 / 指定词 / 强制重做
python3 pipeline/audio/clean_human.py --accents us --only c4_0001 c4_0002
python3 pipeline/audio/clean_human.py --force --refresh-search
```

产物：`dist/releases/human/{us,uk}/*.mp3` + `dist/releases/human/attribution.json`（逐词 `speaker` / `sourceFile` / `sourceUrl` / `license` / `licenseUrl`，满足 CC BY-SA 署名要求）。

无匹配来源或被质检淘汰的词**不会产出真人音频**，前端 `human_first` 模式播放时自动无感回退 Kokoro 统一音色。

## 2. 全量双轨打包与清单：`package_releases.py`

```bash
npm run audio:releases                        # 全量：Kokoro 缺失音频自动续跑合成 → 分包 zip → audio_manifest.json
python3 pipeline/audio/package_releases.py --skip-kokoro-synth   # 只重新打包 / 重算清单
python3 pipeline/audio/package_releases.py --packs cet4_full --limit-words 20  # 小样本联调
```

- 发布词包默认：`cet4_full`（CET-4 考纲全量 4539）+ `cet6_inc`（CET-6 进阶增量 2117）+ `kaoyan_full`（考研考纲全量 5039）= 四六级去重全量 6,656 词 + 考研全量；可用 `--packs cet4_core,cet4_full,cet6_inc,cet6_full` 增补分层包。
- 跨词包同词复用（`seed_kokoro_from_siblings`）：合成前先把其他词包目录里已有同词录音复制进目标词包目录并写入断点状态，因此 `kaoyan_full` 只对 510 个考研独有词真正调用 Kokoro 合成（其余 4,529 词直接复用四六级录音），双口音增量约 4 分钟。
- 三条轨道：`kokoro`（常速统一音色）、`kokoro_slow`（原生慢速复听轨，Kokoro speed=0.85）、`human`（真人原声）。全量重跑命令：`npm run audio:releases`（约 2.6 万条合成，耗时数小时，可中断续跑）。
- Kokoro 合成复用 `synth_challenge_100.py`（自动优先使用 `pipeline/audio/.venv/bin/python`，按输出目录独立断点续传，`--no-pack-write` 不回写词包 JSON）。
- 合成完成后执行 `npm run audio:merge-packs`，把 `dist/releases/kokoro/` 的 `audioFile*` / `audioHash*` / `audioUrl*` 写回四六级词包 JSON，与 100 词闪电包同音色。
- 产物位于 `dist/releases/`（已 gitignore）：

```
dist/releases/
  kokoro/{packId}/{accent}/{wordId}_{hash6}.mp3        全量 Kokoro 常速音频
  kokoro_slow/{packId}/{accent}/{wordId}_{hash6}.mp3   全量 Kokoro 原生慢速复听轨
  human/{accent}/{wordId}_{hash6}.mp3                  通过质检的真人录音（可直接作为 CDN 源）
  audio_{packId}_{accent}_{track}.zip                  离线包（track = kokoro | kokoro_slow | human）
  audio_manifest.json                                  版本化清单
```

- 离线包 zip 为确定性打包（固定条目顺序与时间戳，store 模式）；同词不同 wordId（如 `cet4_full` 与 `cet6_full`）的真人录音会自动别名复用。
- `audio_manifest.json` 关键字段：

| 字段 | 含义 |
|---|---|
| `packs[]` | `packId / accent / track / wordCount / fileCount / expectedWordCount / complete / byteSize / sha256 / url / license` |
| `humanAttribution[accent][wordId]` | `file / hash6 / word / speaker / sourceFile / sourceUrl / license / licenseUrl` |
| `humanAttributionBasePath` | `human/{accent}/{file}`，真人轨在线播放地址 = `{base}/human/{accent}/{file}` |

## 3. 上传与分发（GitHub Releases / Cloudflare R2）

`audio_manifest.json` 里的 `url` 是**相对清单基地址**的相对路径，因此同一套产物可原样部署到任意静态托管：

```bash
# 方式 A：Cloudflare R2（自定义域或 r2.dev 公共域名）
wrangler r2 bucket create minimalist-vocab-audio
wrangler r2 object put minimalist-vocab-audio/audio_manifest.json --file dist/releases/audio_manifest.json
# …… 逐个 zip / human 目录上传（或 rclone sync dist/releases r2:minimalist-vocab-audio）

# 方式 B：GitHub Releases（需用绝对下载前缀作为基地址）
gh release create audio-v1 dist/releases/*.zip dist/releases/audio_manifest.json
# 基地址示例：https://github.com/<owner>/<repo>/releases/download/audio-v1
```

前端在「设置 → 离线语音包」填写基地址（保存在 `settings.audioBaseUrl`）；留空或清单未部署时静默降级为内置音频 + 系统 TTS，不报错。

## 4. 前端消费链路（代码位置）

- `src/adapters/audio/audioCacheKeys.ts`：三轨缓存 Key `us:human:{wordId}` / `us:kokoro:{wordId}` / `us:kokoro_slow:{wordId}`。
- `src/adapters/audio/audioManifest.ts`：清单解析、状态判定（`missing / invalid / ready`）、URL 拼接、当前生效清单。
- `src/adapters/audio/fallback.ts`：`unified` 单轨四级链；`human_first` 双轨级联（真人缓存/CDN → Kokoro 缓存/内置/CDN → TTS）。
- `src/adapters/audio/offlineManager.ts`：清单拉取、`installPack`（fetch 进度 → sha256 校验 → fflate 流式解压 → 逐条写 Cache Storage → IndexedDB 元数据）、取消回滚、删除缓存。
- `src/components/audio/OfflineAudioPanel.vue` / `OfflinePackRow.vue` / `AudioModeSegment.vue` / `HumanVoiceBadge.vue`：设置页「音源模式」切换、「离线语音包管理」面板、列表页「真人」署名微标。

## 5. 已知边界

- 真人录音为开源社区贡献，英音（尤其 `En-uk-*`）覆盖远低于美音；查无录音或响度/时长不过质检的词直接回退 Kokoro，不做凑数。
- 首批真人覆盖以 `cet4_core`（1800 高频）+ `cet6_inc` 为准；`cet6_full` 复用同词录音（别名），无需重复清洗。
- 离线包安装依赖 Cache Storage（H5 / App WebView 现代内核）；老内核 App 会给出「当前设备暂不支持离线语音包安装」提示，不影响在线播放与 TTS 兜底。
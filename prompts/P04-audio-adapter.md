# P04 · 音频适配器：单例播放、按组预取、四级兜底

你是音频工程工程师。只做 `src/adapters/audio/` 及必要的静态目录，不改五屏视觉结构（列表页接线放到 P06）。

## 必读

- SPEC §4 全文
- ARBITRATION C07/C16
- `docs/HANDOFF.md` 中 deck 加载方式

## 必须完成

1. 统一文件名：`{wordId}_{hash6}.mp3`。写工具函数解析/拼装。
2. `AudioPlayer` 单例：
   - App 端：全局唯一 `InnerAudioContext`（或 uni.createInnerAudioContext 且只创建一次）
   - 切词只 `stop()` + 换 `src`，禁止 destroy 后重建
   - H5 可用 `HTMLAudioElement` 单例，行为对齐
3. 兜底链，按顺序尝试，失败自动下一档，禁止抛未捕获异常卡死 UI：
   1. 本地缓存
   2. 首包 `static/audio/builtin/`
   3. `word.audioUrl` CDN
   4. 系统 TTS（H5 用 speechSynthesis；App 能用则用；都不能用则 resolve 并打日志）
4. `prefetchGroup(words)`：进入列表页时后台并发拉取本组音频。
   - App：`uni.downloadFile` → `_doc/audio_cache/`
   - H5：Cache Storage 或 IndexedDB
5. 播放当前词时预解析下一词本地路径。
6. 对外 API 至少包括：
   - `playWord(word, opts?: { onEnded })`
   - `stop()`
   - `prefetchGroup(words)`
   - `resolveLocalPath(word)`
7. 若 100 词 mp3 尚未生产：不要阻塞。写 `scripts/make-placeholder-audio.md` 说明 P12 如何补齐；当前允许全部走 TTS 兜底。若你能本地用任意 **可商用** 方式生成 100 个短 mp3，可以放入 builtin，但必须按 `{wordId}_{hash6}.mp3` 命名，并回写校验。禁止使用 edge-tts。
8. 单测或最小脚本：hash 文件名、兜底顺序、单例不会被创建两次。

## 禁止

- 声波动效、跳动竖条
- 每词 new 一个音频实例
- 改 quiz/scheduler 逻辑

## 验收

- [ ] H5 点播一个单词能出声（mp3 或 TTS）
- [ ] 连续切 10 词无报错
- [ ] 断网时 builtin 或 TTS 仍能返回
- [ ] 更新 HANDOFF：音频 API、当前 100 词是 mp3 还是 TTS 兜底

完成后停止。

# 100 词内置 mp3（P12 已完成）

`challenge_100` 已具备 **100** 个 `static/audio/builtin/c100_*_{hash6}.mp3`（约 **299 KB**），pack 已回写 `audioFile` / `audioHash`。列表领读默认走 **builtin**，TTS 仅末级兜底。

产线文档：**[`pipeline/audio/README.md`](../pipeline/audio/README.md)**（`npm run synth:audio` 全量重跑）。

## 本地产假数据（可选，仅开发）

若仅需验证 mp3 链路、暂无 Kokoro 环境，可用任意 **可商用** 短音频（自制静音或自有录音），但仍须：

- 按内容 MD5 前 6 位重命名；
- 与 pack 中 `audioFile` 一致。

总体积目标约 **350–500 KB**（100 词），超标则降码率而非乱改采样率。

## 验证

```bash
npm test
# 断网 H5：列表点播应优先命中 /static/audio/builtin/，不再默认 TTS
```
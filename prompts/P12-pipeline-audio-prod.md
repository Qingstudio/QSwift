# P12 · 100 词音频生产（KokoroTTS 方案 A，可商用）

你是离线音频产线工程师。为 `challenge_100` 生产可打进安装包的 mp3。不要改 App 业务，除非为替换文件名/回写 hash 所必需。

## 必读

- SPEC §4.1–4.2、§5.4
- 现有 `static/data/pack_challenge_100.json`

## 必须完成

1. 在 `pipeline/audio/` 建立可重复脚本：
   - 读取 pack JSON
   - 用 **KokoroTTS-82M**（Apache-2.0）本地合成美音
   - ffmpeg 转 24kbps（可接受 16–24）/ 22.05kHz / 单声道 mp3
   - 计算文件 MD5，取前 6 位，命名 `{wordId}_{hash6}.mp3`
   - 输出到 `static/audio/builtin/`
   - 回写 pack 内可选字段 `audioFile` 或等价，保证 App 能按 wordId 找到文件
2. 禁止 edge-tts。方案 B 付费精修本步不做，除非用户另行提供 API。
3. 生成 `pipeline/audio/README.md`：环境安装、一条命令全量重跑、失败重试。
4. 抽听至少 10 个词，记录明显错读。
5. 跑通后让 P04 adapter 优先命中 builtin，H5 断网可播。
6. 控制 100 词总体积大约 350–500KB；若明显超出，降码率而不是改采样胡来。

## 禁止

- 把模型大文件误打进 App 安装包
- 使用不可商用音色来源

## 验收

- [ ] 100 个 mp3 齐全且命名含 hash6
- [ ] 脚本可重跑
- [ ] App/H5 列表页不再默认走系统 TTS（抽查 5 词）
- [ ] 更新 HANDOFF

完成后停止。

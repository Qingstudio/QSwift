# P11 · Android 真机与测试 APK

你是首发端工程师。目标：在 Android 上把 H5 已通的闭环跑通，并给出可安装测试包。

## 必读

- SPEC 文首平台、§4 App 落盘、§6.2 App 直连
- `docs/QA-v1.md`

## 必须完成

1. 核对 `manifest.json` Android 权限：网络、必要存储；不要滥加无关权限。
2. 音频：App 单例 InnerAudioContext；缓存目录 `_doc/audio_cache/`；100 词 builtin 能离线播。若 mp3 仍缺，明确列出缺口，TTS 兜底必须在真机验证。
3. 存储：杀进程、清后台再开，进度与设置仍在。
4. 手势：左缘返回不与左滑掌握打架；左滑/右滑阈值真机可用。
5. WebDAV：用坚果云或任意标准 WebDAV 真机完成一次推、一次拉。记录步骤。
6. 安全区：底钮不被手势条挡住，`env(safe-area-inset-bottom)` 生效。
7. 产出测试 APK：
   - 优先 HBuilderX 云打包 debug/自定义证书测试包
   - 若当前环境无法云打包，写清逐步点击路径，并保证 `build:app` 产物完整，让用户能在 HBuilderX 里直接打
8. 写 `docs/ANDROID-TEST.md`：安装、冷启动、断网播音、同步、已知问题。

## 禁止

- 为过审加入与 SPEC 无关的权限说明弹窗堆砌
- 改产品功能

## 验收

- [ ] 真机或模拟器走完：首页→列表→验收→结算
- [ ] 断网可学 100 词包（mp3 或 TTS）
- [ ] 有 APK 或一份不可省略的打包操作单
- [ ] 更新 HANDOFF

完成后停止。

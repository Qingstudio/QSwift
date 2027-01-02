# Android 真机测试与测试 APK（P11）

工程路径：`/Users/san/minimalist-vocab`  
对照：`docs/QA-v1.md`、`SPEC v1.0.6` §4 / §6.2、`docs/HANDOFF.md` P09 WebDAV 步骤。

## 1. 测试 APK 如何产出

当前 CI/本机环境**无法**直接调用 HBuilderX 云打包，需在本机用 HBuilderX 生成安装包。

### 1.1 生成 App 资源（命令行，每次改代码后执行）

```bash
cd /Users/san/minimalist-vocab
npm install
npm test
npm run build:app
```

产物目录：`dist/build/app/`（含 `manifest.json`、`app-service.js`、`static/` 等）。**不要**只拷贝该目录当 APK；下一步需在 HBuilderX 里打成可安装包。

### 1.2 HBuilderX 云打包（推荐 · 测试包）

1. 安装 [HBuilderX](https://www.dcloud.io/hbuilderx.html)（正式版即可）。
2. **文件 → 导入 → 从本地目录导入**，选择 `/Users/san/minimalist-vocab`（整仓，不是 `dist`）。
3. 在 [DCloud 开发者中心](https://dev.dcloud.net.cn/) 创建应用，把生成的 **AppID** 填入 `src/manifest.json` 顶层 `appid`（当前可为空，打包前必填）。
4. **发行 → 原生 App-云打包**：
   - 平台勾选 **Android**
   - 证书选 **使用 DCloud 公用证书**（仅内测）或 **自有证书**（上架前）
   - 打包类型：**正式包** 或 **自定义调试基座**（需真机调试原生模块时用）
5. 等待云端构建，下载 `.apk` 传到手机安装（需允许「未知来源」）。

### 1.3 本地真机运行（不产 APK，适合开发）

1. HBuilderX 导入工程（同上）。
2. 手机开启 USB 调试，连接电脑。
3. **运行 → 运行到手机或模拟器 → 运行到 Android App 基座**。
4. 首次会安装 HBuilder 基座；此后改 H5 资源可「热更」到基座（原生能力变更仍需重编基座）。

### 1.4 热更新（命令行一条命令，开发期推荐）

前置：手机已装 HBuilder 标准基座（`io.dcloud.HBuilder`，本机为 15.39），USB 调试已授权（`adb devices` 可见）。

```bash
cd /Users/san/Documents/10-ai/minimalist-vocab
npm run hot:app
```

脚本 `scripts/hot-reload-app.js` 一条命令串完整流程（**快速通道默认开启**）：

1. 若上次编译产物 `dist/dev/app` 还在：先立即推送现产物到基座并重启基座，**几十秒内「热更已就绪」**
2. 随后启动 `uni -p app` 后台 watch 编译（`src/static/audio` 已有 2.2 万个音频文件，首轮约 5–7 分钟，期间不影响刚推送的版本使用）
3. 产物写稳 1.5s 后 `adb push` 差异文件到基座目录 `/sdcard/Android/data/io.dcloud.HBuilder/apps/HBuilder/www/`，用远端 `app-service.js` 大小做校验
4. `am force-stop io.dcloud.HBuilder` 后重新拉起，基座加载新资源
5. 首次推送完成后，改 `src/` 下任意文件保存即自动重复 3–4

可选参数：`-- --no-fast`（关闭快速通道，等首轮编译完成后才推送）、`-- --no-reload`（只推不重启）、`-- --no-build`（不启编译，仅监听已有 `dist/dev/app`）、`-- --device <serial>`（多设备指定序列号）。

注意：
- 重启基座后页面回到首页（页面栈丢失），`uni.setStorageSync` 进度保留。
- **目录属主坑（已自动处理）**：基座首次运行后 `www/pages/**/*.css` 等文件属主是 app（`u0_a689`），shell 无写权限 → 改 JS 能生效，改页面样式（如 `pages/quiz/quiz.css`）永远推不进去。脚本检测到 `www` 属主不是 `shell` 会把旧目录改名为 `www.bak-<时间戳>` 并新建 shell 拥有的 `www`，再全量推。`adb push` 偶发 `failed to read copy response: EOF` 也是这个原因，不要用退出码判断成败。
- 推送后脚本会比对本地/远端 125 个文件大小清单，不一致的文件单独补推一次，仍不一致则报错。
- 只覆盖 JS / 样式 / 模板改动；`manifest.json` 的原生配置改动仍需重新打基座或云打包。
- 热更对象是 **HBuilder 基座里的 dev 资源**；手机上已装的 `com.minimalist.vocab` 是 release 包（不可调试、无热更通道），正式包验收仍走 `build:app` + 云打包。
- 基座 www 原内容已备份在 `.cache/hbuilder-www-backup/`。

### 1.5 验收「有 APK 或不可省略的操作单」

- 若已云打包：**保留 APK 文件名与打包日期**（不必提交二进制进 git）。
- 若未云打包：**必须**按 §1.1 + §1.2 走完；仅 `npm run build:app` 不等于可安装 APK。

---

## 2. 安装与冷启动

| 步骤 | 期望 |
|---|---|
| 安装 APK | 图标名「极简背词」，无多余权限弹窗堆砌 |
| 冷启动 | 首页掌握 **0 / 100**（新装）、进度尺 0%，无异常 Toast |
| 杀进程 | 系统多任务划掉后重开，掌握量与设置（停顿/连读等）仍在 |
| 清后台再开 | 同杀进程；数据键 `vocab.progress.v1`（`uni.setStorageSync`） |

---

## 3. 五屏闭环（真机 / 模拟器）

按 `docs/QA-v1.md` 用户路径 1–8：

1. 首页 → 开始本组 **10 词**
2. 列表领读、左滑掌握（仍 10 词）、撤回、右滑星标
3. 进 **4 选 1** 验收 → 结算四行 → **再来一组**

**手势：**

- 列表页已关闭 iOS/Android 侧滑返回（`popGesture: none`），避免与左滑掌握冲突。
- 行内左缘 **28px** 不跟滑，减少与系统边缘手势误触；左滑/右滑阈值 **64px**（与 H5 一致）。

**安全区：**

- 首页 / 列表 / 验收 / 结算 / 音标底栏使用 `padding-bottom: calc(... + env(safe-area-inset-bottom))`。
- `manifest.json` → `app-plus.safearea.bottom.offset: auto`。

---

## 4. 断网与音频（100 词包）

| 项目 | 状态（P11 末） |
|---|---|
| `static/audio/builtin/*.mp3` | **0 / 100**（待 P12） |
| 离线词库 | `pack_challenge_100.json` 打进 JS 包，**无需联网**即可调度 |
| 播放链 | 缓存 `_doc/audio_cache/` → 内置 mp3 → CDN → **TTS** |
| App TTS | 优先 WebView `speechSynthesis`；不可用则 **Android `TextToSpeech`（en-US）** |
| 断网测试 | 开飞行模式 → 列表点行 / 领读：应能听到英语发音或极弱占位哔声，**不崩溃** |

真机请抽检 5 词并记在下方「记录表」。

---

## 5. WebDAV（真机，非 H5）

与 `HANDOFF` P09 相同，**必须在 App** 完成（H5 常被 CORS 拦截）：

1. 坚果云 → 账户 → 安全选项 → **第三方应用密码**。
2. App ⚙ → WebDAV：  
   - 地址 `https://dav.jianguoyun.com/dav/`  
   - 邮箱、应用密码（失焦写入侧车键 `vocab.webdav.creds`，不进备份 JSON）
3. **立即推送** → 云端出现 `minimalist-vocab/progress.json`。
4. 另一台设备或 Web 改远端 `progressUpdatedAt` 后，本机跑完一组进战报 → 应出现 **用云端 / 用本地 / 取消**（不静默覆盖）。
5. **立即拉取** → 远端较新时整包替换本地，并写 `vocab.progress.snapshot`。

---

## 6. Android 权限（已核对）

`src/manifest.json` → `distribute.android.permissions` 仅保留：

- `INTERNET`（WebDAV、未来 CDN 预取）
- `ACCESS_NETWORK_STATE`
- `VIBRATE`（滑动手感反馈）

已移除相机、电话状态、账户等与背词无关的模板权限。

---

## 7. 已知问题 / 待 P12

- 内置 mp3 全缺；上架前需 P12 补齐 100 个 `{wordId}_{hash6}.mp3`。
- 首页副文案仍写「首包离线音频已就绪」（C07，音频实际 TTS 兜底）。
- 自定义导航栏未单独加 `statusBarHeight` 顶内边距；异形屏顶栏若被遮挡，可在后续 UI 小版本用 `uni.getSystemInfoSync().statusBarHeight` 补齐（非 P11 阻断）。
- `appid` 为空时云打包会失败，打包前必填 DCloud AppID。

---

## 8. 真机记录表（手工填写）

| 日期 | 设备 / Android 版本 | 闭环 1–8 | 断网 5 词播音 | WebDAV 推/拉 | APK 来源 |
|---|---|---|---|---|---|
| | | ☐ | ☐ | ☐ | 云打包 / 基座运行 |

---

## 9. 上架前加固：关闭系统备份与 WebDAV 凭据保护

背景：`android:allowBackup` 系统默认 `true`，可能把应用沙箱数据（含 WebDAV 侧车凭据 `vocab.webdav.creds`）纳入厂商云备份/ADB 备份。已核对 uni-app 官方 manifest 文档（2027-01）：`src/manifest.json` 的 `app-plus.distribute.android` 节点**没有** `allowBackup` 配置键，在 JSON 里自造该键会被 HBuilderX 云打包忽略，必须在最终 APK 的原生 `AndroidManifest.xml` 层设置。

### 9.1 方式一：Android 离线打包（推荐，最直接）

1. 按 DCloud「App 离线打包」文档下载 Android 离线 SDK，用 Android Studio 打开离线工程；把 `npm run build:app` 的 `dist/build/app` 资源按文档放入工程（通常是 `apps/__UNI__B191DB6/www`）。
2. 编辑 `app/src/main/AndroidManifest.xml`，在 `<manifest>` 根节点加 `xmlns:tools`，并在 `<application>` 上关闭备份：

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <application
        android:allowBackup="false"
        android:fullBackupContent="false"
        tools:replace="android:allowBackup,android:fullBackupContent"
        ... >
        <!-- DCloud 代理 Activity、你的业务 Activity 等保持原样 -->
    </application>
</manifest>
```

> 若 Manifest Merger 没有报属性冲突，可省略 `tools:replace`；报 `allowBackup` 冲突时必须保留 `tools:replace`。

3. Android Studio 出包后验证合并结果：

```bash
# 方法 A：aapt 查看 badging（部分版本不直接输出 allowBackup）
$ANDROID_HOME/build-tools/<ver>/aapt dump xmltree app-release.apk AndroidManifest.xml | grep -i backup
# 方法 B：Android Studio → Build → Analyze APK → 选 APK → 查看 AndroidManifest.xml 中 allowBackup=false
```

### 9.2 方式二：HBuilderX 云打包 + 最小本地原生插件

云打包不直接暴露 Manifest 属性编辑，可用一个只含 Manifest 覆盖的最小 Android Library 原生插件（AAR）：其 `AndroidManifest.xml` 声明

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">
    <application
        android:allowBackup="false"
        tools:replace="android:allowBackup" />
</manifest>
```

在 `src/manifest.json` → App 原生插件配置中加入该本地插件后再云打包，Manifest Merger 会合并该属性。插件需自行用 Android Studio 打包为 AAR 并按 HBuilderX 原生插件目录规范放置（`package.json` + `android/`），成本高于方式一，适合后续已有原生插件体系时一并做。

### 9.3 WebDAV 凭据现状与建议

- 凭据保存在 App 沙箱 uni.storage 的独立侧车键 `vocab.webdav.creds`，**不写入**导出的备份 JSON（见 `src/adapters/sync/keys.ts`、`backup.ts` 导出白名单）。
- 真 Keystore 硬件支持的加密需要原生插件（当前工程未安装任何原生插件）；在 JS 层用 deviceId 做密钥混淆只能避免肉眼/截图看到明文，**不是真正加密**，不建议作为安全承诺。
- 现实建议：① §9.1/§9.2 关闭系统备份是当前最有效的缓解；② WebDAV 仅使用 **HTTPS** 地址（坚果云默认 `https://dav.jianguoyun.com/dav/`），不要在公共/共享设备的 H5 端保存密码（H5 还受 CORS 限制）；③ 密码使用坚果云「第三方应用密码」，设备丢失时在服务端吊销。
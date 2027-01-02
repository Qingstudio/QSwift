<script setup lang="ts">
import { onLaunch, onShow, onHide } from "@dcloudio/uni-app";
import { initAppStorage, flushAppStorage } from "@/state/appStorage";
import { preloadAudioManifest } from "@/adapters/audio/offlineManager";
import { consumeBootstrapCorruptNotice } from "@/adapters/storage/bootstrap";

onLaunch(() => {
  initAppStorage();
  // 启动自愈：若本地 root 损坏已被隔离，明确告知用户可从备份恢复
  const corrupt = consumeBootstrapCorruptNotice();
  if (corrupt) {
    uni.showToast({
      title: "本地数据异常已隔离，可在设置中导入备份恢复",
      icon: "none",
      duration: 3600,
    });
  }
  // 预加载离线语音包清单（失败静默：自动回退内置音频 / 系统 TTS）
  preloadAudioManifest();
  // 全局错误兜底：避免静默白屏，问题可在调试期经控制台定位
  // #ifdef APP-PLUS
  uni.onError?.((err) => {
    console.warn("[QSwift] uni.onError:", err);
  });
  // #endif
  // H5 关闭/刷新标签页时把节流中的最后一次进度落盘
  // #ifdef H5
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", () => {
      try {
        flushAppStorage();
      } catch {
        /* 配额异常已在 flush 内提示 */
      }
    });
  }
  // #endif
});
onShow(() => {
  /* 回前台：页面级 onShow 负责恢复计时与调度时钟 */
});
onHide(() => {
  // 退后台前把节流中的进度写盘，防杀进程丢最后 400ms 内的作答
  try {
    flushAppStorage();
  } catch {
    /* 配额异常已在 flush 内提示并保留待写 */
  }
});
</script>
<style>
@import "./styles/tokens.css";
@import "./styles/shell.css";
</style>

<script setup lang="ts">
import { onLaunch, onShow, onHide } from "@dcloudio/uni-app";
import { initAppStorage } from "@/state/appStorage";
import { preloadAudioManifest } from "@/adapters/audio/offlineManager";

onLaunch(() => {
  initAppStorage();
  // 预加载离线语音包清单（失败静默：自动回退内置音频 / 系统 TTS）
  preloadAudioManifest();
  console.log("App Launch");
});
onShow(() => {
  console.log("App Show");
});
onHide(() => {
  console.log("App Hide");
});
</script>
<style>
@import "./styles/tokens.css";
@import "./styles/shell.css";
</style>

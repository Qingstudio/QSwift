<template>
  <view class="shell-wrap" :class="{ 'theme-dark': isDark }">
    <view class="device-shell" :style="shellStyle">
      <slot />
    </view>
    <!-- #ifdef H5 -->
    <view class="kbd-bar">{{ kbdHint }}</view>
    <!-- #endif -->
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { initTheme, themeMode } from "@/state/theme";
import { applyStatusBarPadding, statusBarPaddingPx } from "@/utils/layoutInsets";

initTheme();
applyStatusBarPadding();
onMounted(() => {
  applyStatusBarPadding();
  // #ifdef H5
  if (typeof window !== "undefined") {
    updateRoute();
    window.addEventListener("hashchange", updateRoute);
  }
  // #endif
});

onUnmounted(() => {
  // #ifdef H5
  if (typeof window !== "undefined") {
    window.removeEventListener("hashchange", updateRoute);
  }
  // #endif
});

const isDark = computed(() => themeMode.value === "dark");

const shellStyle = computed(() => ({
  "--shell-status-bar-height": `${statusBarPaddingPx.value}px`,
}));

/** 桌面底部快捷键提示随当前页面切换，避免在答题页展示无效的列表按键 */
const routeHash = ref("");

function updateRoute() {
  routeHash.value = typeof window !== "undefined" ? window.location.hash : "";
}

const kbdHint = computed(() => {
  const hash = routeHash.value;
  if (hash.includes("/pages/quiz/quiz")) {
    return "快捷键：1-4 选义 · Space 播音/下一词 · Enter 下一词 · R 回忆 · I 音标 · Z 撤回/记错";
  }
  if (hash.includes("/pages/list/list")) {
    return "快捷键：Space 播音 · L 领读 · ←/X 左滑掌握 · →/S 标星 · Z 撤回";
  }
  if (hash.includes("/pages/browse/browse")) {
    return "浏览：点击词条播放发音 · 支持中英文搜索与筛选";
  }
  if (hash.includes("/pages/phonetics/phonetics")) {
    return "音标课堂：点按音标或例词播放发音";
  }
  if (hash.includes("/pages/summary/summary")) {
    return "战报：Tab 在按钮间移动 · Enter 激活当前操作";
  }
  return "快捷键：Tab 切换控件 · Enter 确认 · ←/→ 切换学习/段位";
});
</script>

<style scoped>
.shell-wrap {
  width: 100%;
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  scrollbar-width: none;
}

.device-shell {
  width: 100%;
  height: 100vh;
  height: 100dvh;
  padding-top: max(var(--shell-status-bar-height, 0px), env(safe-area-inset-top));
  background: var(--bg);
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
  scrollbar-width: none;
}

/* #ifdef H5 */
@media (min-width: 501px) {
  .device-shell {
    width: 375px;
    height: min(812px, 90dvh);
    border: 1px solid #d4d6dc;
    border-radius: 0;
    box-shadow: 0 22px 54px rgba(0, 0, 0, 0.08);
  }
}

.kbd-bar {
  display: none;
  margin-top: 10px;
  font-size: 11px;
  color: var(--ink-2);
  letter-spacing: 0.2px;
  text-align: center;
  max-width: 375px;
  padding: 0 8px;
}

@media (min-width: 501px) {
  .kbd-bar {
    display: block;
  }
}
/* #endif */
</style>
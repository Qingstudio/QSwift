<template>
  <view class="shell-wrap" :class="{ 'theme-dark': isDark }">
    <view class="device-shell" :style="shellStyle">
      <slot />
    </view>
    <!-- #ifdef H5 -->
    <view class="kbd-bar">
      快捷键：Space 播音/下一词 · L 领读 · ←/X 左滑掌握补词 · →/S 右滑标星 · Z 撤回 · 1-4 选义
    </view>
    <!-- #endif -->
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";
import { initTheme, themeMode } from "@/state/theme";
import { applyStatusBarPadding, statusBarPaddingPx } from "@/utils/layoutInsets";

initTheme();
applyStatusBarPadding();
onMounted(() => {
  applyStatusBarPadding();
});

const isDark = computed(() => themeMode.value === "dark");

const shellStyle = computed(() => ({
  "--shell-status-bar-height": `${statusBarPaddingPx.value}px`,
}));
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
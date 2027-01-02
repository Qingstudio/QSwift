<template>
  <view class="quiz-header">
    <view class="quiz-header-row">
      <view class="quiz-header-left">
        <button
          type="button"
          class="close-btn"
          aria-label="退出测验"
          @tap="emit('close')"
        >
          ✕
        </button>
        <text class="progress-text">{{ progressText }}</text>
      </view>
      <view class="quiz-header-right">
        <button
          type="button"
          class="blind-pill"
          :class="{ active: blindListen }"
          @tap="emit('toggle-blind')"
        >
          {{ blindListen ? "盲听: 开" : "盲听: 关" }}
        </button>
        <SettingsGearButton @tap="emit('open-settings')" />
      </view>
    </view>
    <view class="progress-rail" aria-hidden="true">
      <view
        class="progress-rail-fill"
        :style="{ width: `${progressPercent}%` }"
      />
    </view>
  </view>
</template>

<script setup lang="ts">
import SettingsGearButton from "@/components/SettingsGearButton.vue";

defineProps<{
  progressText: string;
  progressPercent: number;
  blindListen: boolean;
}>();

const emit = defineEmits<{
  close: [];
  "toggle-blind": [];
  "open-settings": [];
}>();
</script>

<style scoped>
/* 顶部安全区由 DeviceShell 统一适配 max(statusBarHeight, env(safe-area-inset-top)) */
.quiz-header {
  flex: 0 0 auto;
  width: 100%;
  background: var(--surface);
}

.quiz-header-row {
  height: 48px;
  padding: 0 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.quiz-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.close-btn {
  width: 30px;
  height: 30px;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--ink);
  font-size: 19px;
  font-weight: 400;
  line-height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.close-btn::after {
  border: none;
}

.progress-text {
  font-size: 14px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
  white-space: nowrap;
}

.quiz-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.blind-pill {
  margin: 0;
  padding: 0 11px;
  height: 28px;
  line-height: 28px;
  border-radius: 999px;
  border: 1px solid var(--hairline);
  background: var(--bg);
  color: var(--ink-2);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.blind-pill::after {
  border: none;
}

.blind-pill.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.progress-rail {
  width: 100%;
  height: 3px;
  background: var(--line-soft);
}

.progress-rail-fill {
  height: 100%;
  background: var(--accent);
  transition: width 0.24s ease;
}
</style>

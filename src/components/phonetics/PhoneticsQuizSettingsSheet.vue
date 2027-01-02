<template>
  <view v-if="open" class="rhythm-sheet-root" @tap="emit('close')">
    <view class="rhythm-sheet-panel" @tap.stop>
      <view class="rhythm-sheet-head">
        <text class="rhythm-sheet-title">通关检验设置</text>
        <button type="button" class="rhythm-sheet-close" @tap="emit('close')">完成</button>
      </view>

      <view class="rhythm-sec-label">答对自动下一题</view>
      <view class="rhythm-chip-row">
        <button
          v-for="ms in autoNextOptions"
          :key="ms"
          type="button"
          class="rhythm-chip"
          :class="{ active: autoNextMs === ms }"
          @tap="pickAutoNext(ms)"
        >
          {{ labelAutoNext(ms) }}
        </button>
      </view>

      <view class="rhythm-sec-label">答对反馈</view>
      <view class="toggle-row">
        <text class="toggle-label">答对自动朗读例词</text>
        <button
          type="button"
          class="toggle-pill"
          :class="{ on: autoReadExamples }"
          @tap="setAutoRead(!autoReadExamples)"
        >
          {{ autoReadExamples ? "开" : "关" }}
        </button>
      </view>
      <view class="toggle-row">
        <text class="toggle-label">答错自动重播原音</text>
        <button
          type="button"
          class="toggle-pill"
          :class="{ on: autoReplayWrong }"
          @tap="setAutoReplay(!autoReplayWrong)"
        >
          {{ autoReplayWrong ? "开" : "关" }}
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { updateSettings } from "@/core/settings";
import { initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";
import {
  labelPhoneticsAutoNext,
  normalizePhoneticsAutoNextMs,
  PHONETICS_AUTO_NEXT_OPTIONS,
  type PhoneticsAutoNextOnCorrectMs,
} from "@/utils/phoneticsAutoNext";

defineProps<{ open: boolean }>();

const emit = defineEmits<{ close: [] }>();

const autoNextOptions = PHONETICS_AUTO_NEXT_OPTIONS;

const autoNextMs = computed(() =>
  normalizePhoneticsAutoNextMs(storageRoot.value?.settings.phoneticsAutoNextOnCorrectMs)
);

const autoReadExamples = computed(
  () => storageRoot.value?.settings.phoneticsAutoReadExamplesOnCorrect !== false
);

const autoReplayWrong = computed(
  () => storageRoot.value?.settings.phoneticsAutoReplayPromptOnWrong === true
);

function labelAutoNext(ms: PhoneticsAutoNextOnCorrectMs): string {
  return labelPhoneticsAutoNext(ms);
}

function persist(partial: Parameters<typeof updateSettings>[1]) {
  const root = initAppStorage();
  saveAppStorageRoot(updateSettings(root, partial, Date.now()));
}

function pickAutoNext(ms: PhoneticsAutoNextOnCorrectMs) {
  persist({ phoneticsAutoNextOnCorrectMs: ms });
}

function setAutoRead(on: boolean) {
  persist({ phoneticsAutoReadExamplesOnCorrect: on });
}

function setAutoReplay(on: boolean) {
  persist({ phoneticsAutoReplayPromptOnWrong: on });
}
</script>

<style scoped>
.rhythm-sheet-root {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.rhythm-sheet-panel {
  width: 100%;
  max-width: 420px;
  background: var(--surface);
  border-radius: 16px 16px 0 0;
  padding: 14px 16px calc(18px + env(safe-area-inset-bottom));
  box-sizing: border-box;
}

.rhythm-sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.rhythm-sheet-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.rhythm-sheet-close {
  border: none;
  background: transparent;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  padding: 4px 0;
}

.rhythm-sheet-close::after {
  border: none;
}

.rhythm-sec-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-2);
  letter-spacing: 0.4px;
  margin: 10px 0 8px;
}

.rhythm-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rhythm-chip {
  margin: 0;
  padding: 0 12px;
  height: 34px;
  line-height: 34px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
}

.rhythm-chip::after {
  border: none;
}

.rhythm-chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid var(--line-soft);
}

.toggle-row:last-child {
  border-bottom: none;
}

.toggle-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.toggle-pill {
  margin: 0;
  min-width: 52px;
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-2);
}

.toggle-pill::after {
  border: none;
}

.toggle-pill.on {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}
</style>
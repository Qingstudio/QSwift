<template>
  <view class="sr-panel">
    <view class="sr-field">
      <text class="sr-label">朗读语速</text>
      <view class="sr-seg">
        <button
          v-for="step in rateSteps"
          :key="step"
          type="button"
          class="sr-seg-btn"
          :class="{ active: rate === step }"
          @tap="pickRate(step)"
        >
          {{ speechRateLabel(step) }}
        </button>
      </view>
    </view>

    <view class="sr-toggle-row">
      <view class="sr-toggle-copy">
        <text class="sr-toggle-title">双读 · 跟读留白</text>
        <text class="sr-toggle-sub">
          一次发音：常读 → 留白给你跟读 → 慢速复听；新词先慢后常
        </text>
      </view>
      <switch :checked="doubleRead" color="#111111" @change="onDoubleReadChange" />
    </view>

    <view v-if="doubleRead" class="sr-field">
      <text class="sr-label">跟读留白</text>
      <view class="sr-seg">
        <button
          v-for="ms in gapSteps"
          :key="ms"
          type="button"
          class="sr-seg-btn"
          :class="{ active: readGapMs === ms }"
          @tap="pickGap(ms)"
        >
          {{ readGapLabel(ms) }}
        </button>
      </view>
    </view>

    <text class="sr-preview">{{ preview }}</text>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";
import { updateSettings } from "@/core/settings";
import type { StorageRoot } from "@/core/types";
import {
  READ_GAP_MS_STEPS,
  SPEECH_RATE_STEPS,
  doubleReadFromSettings,
  readGapLabel,
  readGapMsFromSettings,
  speechRateFromSettings,
  speechRateLabel,
  type ReadGapMs,
  type SpeechRate,
} from "@/utils/speechRate";

const rateSteps = SPEECH_RATE_STEPS;
const gapSteps = READ_GAP_MS_STEPS;

const settings = computed(() => storageRoot.value?.settings);
const rate = computed(() => speechRateFromSettings(settings.value));
const doubleRead = computed(() => doubleReadFromSettings(settings.value));
const readGapMs = computed(() => readGapMsFromSettings(settings.value));

const preview = computed(() => {
  const base = `当前：${speechRateLabel(rate.value)}`;
  if (!doubleRead.value) {
    return `${base} · 单读（点一下读一遍）；慢读按钮单独播慢速`;
  }
  return `${base} · 双读（留白 ${readGapLabel(readGapMs.value)} 后慢速复听）；慢速优先播原生慢速轨，缺失时自动降速兜底`;
});

function ensureRoot(): StorageRoot {
  return storageRoot.value ?? initAppStorage();
}

function pickRate(next: SpeechRate) {
  const root = ensureRoot();
  if (speechRateFromSettings(root.settings) === next) return;
  saveAppStorageRoot(updateSettings(root, { speechRate: next }, Date.now()));
}

function pickGap(next: ReadGapMs) {
  const root = ensureRoot();
  if (readGapMsFromSettings(root.settings) === next) return;
  saveAppStorageRoot(updateSettings(root, { readGapMs: next }, Date.now()));
}

function onDoubleReadChange(e: Event) {
  const detail = (e as unknown as { detail?: { value?: boolean } }).detail;
  const checked = Boolean(detail?.value);
  const root = ensureRoot();
  if (doubleReadFromSettings(root.settings) === checked) return;
  saveAppStorageRoot(updateSettings(root, { doubleRead: checked }, Date.now()));
}
</script>

<style scoped>
.sr-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sr-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sr-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--ink-2);
}

.sr-seg {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.sr-seg-btn {
  margin: 0;
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
}

.sr-seg-btn::after {
  border: none;
}

.sr-seg-btn.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
  font-weight: 700;
}

.sr-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line-soft);
}

.sr-toggle-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sr-toggle-title {
  font-size: 13px;
  font-weight: 600;
  color: #111111;
  line-height: 1.35;
}

.sr-toggle-sub {
  font-size: 11px;
  line-height: 1.45;
  color: #6b7280;
}

.sr-preview {
  font-size: 12px;
  line-height: 1.45;
  color: var(--ink-2);
}
</style>

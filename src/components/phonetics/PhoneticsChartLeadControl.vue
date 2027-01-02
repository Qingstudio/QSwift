<template>
  <view
    class="lead-anchor"
    :class="{ 'lead-anchor--open': settingsOpen }"
  >
    <view class="lead-split">
      <button
        type="button"
        class="lead-split-main"
        :class="{ 'lead-split-main--on': playing }"
        @tap="$emit('toggle-play')"
      >
        <text>{{ playLabel }}</text>
      </button>
      <view class="lead-split-divider" aria-hidden="true" />
      <button
        type="button"
        class="lead-split-config"
        @tap.stop="$emit('toggle-settings')"
      >
        {{ configSummary }}
      </button>
    </view>
    <LeadReadingSettingsPopover
      :open="settingsOpen"
      :play-repeat="playRepeat"
      :pause-ms="pauseMs"
      pause-label="间隔停顿"
      popover-align="end"
      show-title
      show-read-content
      :read-content="readContent"
      @pick-repeat="$emit('pick-repeat', $event)"
      @pick-pause="$emit('pick-pause', $event)"
      @pick-read-content="$emit('pick-read-content', $event)"
    />
  </view>
</template>

<script setup lang="ts">
import LeadReadingSettingsPopover from "@/components/LeadReadingSettingsPopover.vue";
import type { PhoneticsReadContent } from "@/utils/phoneticsUi";
import type { PauseMsStep } from "@/utils/listUi";

defineProps<{
  playing: boolean;
  playLabel: string;
  configSummary: string;
  settingsOpen: boolean;
  playRepeat: 1 | 2 | 3;
  pauseMs: PauseMsStep;
  readContent: PhoneticsReadContent;
}>();

defineEmits<{
  "toggle-play": [];
  "toggle-settings": [];
  "pick-repeat": [n: 1 | 2 | 3];
  "pick-pause": [ms: PauseMsStep];
  "pick-read-content": [mode: PhoneticsReadContent];
}>();
</script>

<style scoped>
.lead-anchor {
  position: relative;
  flex-shrink: 0;
}

.lead-anchor--open {
  z-index: 26;
}

.lead-split {
  display: flex;
  align-items: stretch;
  height: 34px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  overflow: hidden;
}

.lead-split-main,
.lead-split-config {
  margin: 0;
  padding: 0 10px;
  border: none;
  background: transparent;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.lead-split-main {
  color: var(--ink);
}

.lead-split-main--on {
  background: var(--accent);
  color: var(--accent-contrast);
}

.lead-split-config {
  color: var(--ink-2);
  font-weight: 500;
  font-size: 11px;
  padding-left: 8px;
  padding-right: 8px;
}

.lead-split-main::after,
.lead-split-config::after {
  border: none;
}

.lead-split-divider {
  width: 1px;
  align-self: stretch;
  margin: 7px 0;
  background: var(--line);
  flex-shrink: 0;
}
</style>
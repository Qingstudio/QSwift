<template>
  <view
    v-if="open"
    class="lead-popover-panel"
    :class="`lead-popover-panel--${popoverAlign}`"
    @tap.stop
  >
    <text v-if="showTitle" class="lead-popover-title">领读设置</text>

    <view class="lead-popover-field">
      <text class="lead-popover-label">连读次数</text>
      <view class="lead-seg lead-seg--3">
        <button
          v-for="n in repeatOptions"
          :key="n"
          type="button"
          class="lead-seg-btn"
          :class="{ active: playRepeat === n }"
          @tap="emit('pickRepeat', n)"
        >
          {{ n }}×
        </button>
      </view>
    </view>

    <view class="lead-popover-field">
      <text class="lead-popover-label">{{ pauseLabel }}</text>
      <view class="lead-seg lead-seg--4">
        <button
          v-for="ms in pauseOptions"
          :key="ms"
          type="button"
          class="lead-seg-btn"
          :class="{ active: pauseMs === ms }"
          @tap="emit('pickPause', ms)"
        >
          {{ pauseSecLabel(ms) }}
        </button>
      </view>
    </view>

    <view v-if="showReadContent" class="lead-popover-field lead-popover-field--last">
      <text class="lead-popover-label">朗读内容</text>
      <view class="lead-seg lead-seg--2">
        <button
          type="button"
          class="lead-seg-btn"
          :class="{ active: readContent === 'symbol_only' }"
          @tap="emit('pickReadContent', 'symbol_only')"
        >
          仅音标
        </button>
        <button
          type="button"
          class="lead-seg-btn"
          :class="{ active: readContent === 'with_examples' }"
          @tap="emit('pickReadContent', 'with_examples')"
        >
          音标与例词
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { PAUSE_MS_STEPS, pauseSecLabel, type PauseMsStep } from "@/utils/listUi";
import type { PhoneticsReadContent } from "@/utils/phoneticsUi";

export type { PhoneticsReadContent };

withDefaults(
  defineProps<{
    open: boolean;
    playRepeat: 1 | 2 | 3;
    pauseMs: PauseMsStep;
    pauseLabel?: string;
    showReadContent?: boolean;
    readContent?: PhoneticsReadContent;
    /** 顶栏靠右时应用 end，避免弹层向右超出壳层被裁切 */
    popoverAlign?: "start" | "end";
    showTitle?: boolean;
  }>(),
  {
    pauseLabel: "词间停顿",
    showReadContent: false,
    readContent: "symbol_only",
    popoverAlign: "start",
    showTitle: false,
  }
);

const emit = defineEmits<{
  pickRepeat: [1 | 2 | 3];
  pickPause: [PauseMsStep];
  pickReadContent: [PhoneticsReadContent];
}>();

const repeatOptions = [1, 2, 3] as const;
const pauseOptions = PAUSE_MS_STEPS;
</script>

<style scoped>
.lead-popover-panel {
  position: absolute;
  top: calc(100% + 6px);
  z-index: 26;
  width: 288px;
  max-width: min(288px, calc(100vw - 24px));
  padding: 14px;
  background: var(--surface, #ffffff);
  border: 1px solid var(--line, #e4e4e7);
  border-radius: 14px;
  box-shadow:
    0 12px 32px rgba(0, 0, 0, 0.1),
    0 2px 8px rgba(0, 0, 0, 0.04);
  box-sizing: border-box;
}

.lead-popover-panel--start {
  left: 0;
  right: auto;
}

.lead-popover-panel--end {
  left: auto;
  right: 0;
}

.lead-popover-title {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink, #18181b);
  margin-bottom: 12px;
  letter-spacing: 0.2px;
}

.lead-popover-field {
  margin-bottom: 14px;
}

.lead-popover-field--last {
  margin-bottom: 0;
}

.lead-popover-label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-2, #71717a);
  letter-spacing: 0.3px;
  margin-bottom: 6px;
}

.lead-seg {
  display: grid;
  gap: 0;
  padding: 3px;
  border-radius: 10px;
  border: 1px solid var(--line, #e4e4e7);
  background: var(--bg, #f4f4f5);
  box-sizing: border-box;
}

.lead-seg--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.lead-seg--4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.lead-seg--2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.lead-seg-btn {
  margin: 0;
  height: 32px;
  min-height: 32px;
  line-height: 1.2;
  border-radius: 7px;
  border: none;
  background: transparent;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink, #18181b);
  padding: 0 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-variant-numeric: tabular-nums;
  min-width: 0;
}

.lead-seg-btn::after {
  border: none;
}

.lead-seg-btn.active {
  background: var(--accent);
  color: var(--accent-contrast);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}

.lead-seg--2 .lead-seg-btn {
  font-size: 11px;
  padding: 0 6px;
}
</style>
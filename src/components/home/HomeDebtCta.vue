<template>
  <view v-if="todayCount > 0 || resumeDebt" class="debt-block">
    <text class="debt-caption">今日待清偿</text>
    <view class="debt-main">
      <text class="debt-count">{{ displayCount }}</text>
      <text class="debt-unit">词</text>
    </view>
    <text v-if="deferredHint" class="debt-hint">{{ deferredHint }}</text>
    <button
      type="button"
      class="debt-btn"
      :disabled="disabled"
      @tap="$emit('start')"
    >
      {{ buttonLabel }} →
    </button>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  todayCount: number;
  deferredCount: number;
  resumeDebt?: boolean;
  resumeRemaining?: number;
  disabled?: boolean;
}>();

defineEmits<{ start: [] }>();

const displayCount = computed(() =>
  props.resumeDebt ? (props.resumeRemaining ?? props.todayCount) : props.todayCount
);

const deferredHint = computed(() => {
  if (props.resumeDebt || props.deferredCount <= 0) {
    return "";
  }
  return "已按紧急度截取今日上限，其余顺延";
});

const buttonLabel = computed(() =>
  props.resumeDebt ? "继续清偿" : "清偿"
);
</script>

<style scoped>
.debt-caption {
  text-align: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-2);
  letter-spacing: 0.2px;
}

.debt-block {
  margin: 12px 16px 0;
  padding: 18px 18px 16px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
}

.debt-main {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 6px;
  font-variant-numeric: tabular-nums;
}

.debt-count {
  font-size: 44px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -1px;
  color: var(--ink);
}

.debt-unit {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink-2);
}

.debt-hint {
  text-align: center;
  font-size: 11px;
  color: var(--ink-3);
  line-height: 1.35;
}

.debt-btn {
  width: 100%;
  height: 52px;
  margin: 2px 0 0;
  background: var(--accent);
  color: var(--accent-contrast);
  border: none;
  border-radius: 16px;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.3px;
}

.debt-btn:active {
  opacity: 0.88;
}

.debt-btn[disabled] {
  opacity: 0.45;
}
</style>
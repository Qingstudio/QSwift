<template>
  <view class="seg-wrap" :class="{ embedded: !!embedded }">
    <button
      v-for="t in tabs"
      :key="t.id"
      type="button"
      class="seg-btn"
      :class="{ active: modelValue === t.id }"
      @tap="$emit('update:modelValue', t.id)"
    >
      {{ t.label }}
    </button>
  </view>
</template>

<script setup lang="ts">
defineProps<{
  modelValue: "chart" | "quiz";
  /** 顶栏内嵌：去掉外边距并保证窄屏单行展示 */
  embedded?: boolean;
}>();

defineEmits<{
  "update:modelValue": [value: "chart" | "quiz"];
}>();

const tabs = [
  { id: "chart" as const, label: "48音标表" },
  { id: "quiz" as const, label: "通关检验" },
];
</script>

<style scoped>
.seg-wrap {
  display: flex;
  gap: 4px;
  margin: 10px 12px 0;
  padding: 4px;
  border-radius: 12px;
  background: var(--surface-muted);
  flex-shrink: 0;
}

.seg-wrap.embedded {
  flex: 1;
  min-width: 0;
  max-width: min(240px, calc(100vw - 120px));
  margin: 0;
}

.seg-btn {
  flex: 1;
  margin: 0;
  padding: 9px 8px;
  border: none;
  border-radius: 9px;
  background: transparent;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-2);
  line-height: 1.2;
  white-space: nowrap;
}

.seg-wrap.embedded .seg-btn {
  padding: 7px 6px;
  font-size: 12px;
}

.seg-btn::after {
  border: none;
}

.seg-btn.active {
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
}
</style>
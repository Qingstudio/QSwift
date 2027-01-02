<template>
  <view class="layout-seg">
    <view
      class="layout-seg-thumb"
      :class="{ 'layout-seg-thumb--grid': modelValue === 'grid' }"
      aria-hidden="true"
    />
    <button
      type="button"
      class="layout-seg-btn"
      :class="{ active: modelValue === 'list' }"
      @tap="pick('list')"
    >
      纵向列表 (1×4)
    </button>
    <button
      type="button"
      class="layout-seg-btn"
      :class="{ active: modelValue === 'grid' }"
      @tap="pick('grid')"
    >
      四宫格 (2×2)
    </button>
  </view>
</template>

<script setup lang="ts">
import type { QuizOptionLayout } from "@/utils/quizOptionLayout";

const props = defineProps<{
  modelValue: QuizOptionLayout;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: QuizOptionLayout];
}>();

function pick(next: QuizOptionLayout) {
  if (next === props.modelValue) return;
  emit("update:modelValue", next);
}
</script>

<style scoped>
.layout-seg {
  position: relative;
  display: flex;
  align-items: stretch;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  padding: 3px;
  overflow: hidden;
}

.layout-seg-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc(50% - 3px);
  border-radius: 9px;
  background: var(--accent);
  transition: transform 180ms ease;
  transform: translateX(0);
  pointer-events: none;
  z-index: 0;
}

.layout-seg-thumb--grid {
  transform: translateX(calc(100% + 3px));
}

.layout-seg-btn {
  position: relative;
  z-index: 1;
  flex: 1;
  margin: 0;
  min-height: 38px;
  padding: 8px 6px;
  border: none;
  border-radius: 9px;
  background: transparent;
  font-size: 12px;
  font-weight: 500;
  color: var(--ink-2);
  line-height: 1.2;
  white-space: nowrap;
  transition: color 180ms ease;
}

.layout-seg-btn::after {
  border: none;
}

.layout-seg-btn.active {
  color: var(--accent-contrast);
  font-weight: 700;
}
</style>

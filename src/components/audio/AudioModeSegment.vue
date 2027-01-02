<template>
  <view class="am-seg">
    <view class="am-seg-thumb" :class="{ 'am-seg-thumb--human': modelValue === 'human_first' }" />
    <button
      type="button"
      class="am-seg-btn"
      :class="{ active: modelValue === 'unified' }"
      @tap="pick('unified')"
    >
      极简统一音色
    </button>
    <button
      type="button"
      class="am-seg-btn"
      :class="{ active: modelValue === 'human_first' }"
      @tap="pick('human_first')"
    >
      真人原声优先
    </button>
  </view>
</template>

<script setup lang="ts">
import type { AudioMode } from "@/utils/audioMode";

const props = defineProps<{
  modelValue: AudioMode;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: AudioMode];
}>();

function pick(next: AudioMode) {
  if (next === props.modelValue) return;
  emit("update:modelValue", next);
}
</script>

<style scoped>
.am-seg {
  position: relative;
  display: flex;
  align-items: stretch;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--bg);
  padding: 3px;
  overflow: hidden;
}

.am-seg-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc(50% - 3px);
  border-radius: 999px;
  background: var(--accent);
  transition: transform 175ms ease;
  transform: translateX(0);
  pointer-events: none;
  z-index: 0;
}

.am-seg-thumb--human {
  transform: translateX(calc(100% + 3px));
}

.am-seg-btn {
  position: relative;
  z-index: 1;
  flex: 1;
  margin: 0;
  min-height: 36px;
  padding: 8px 8px;
  border: none;
  border-radius: 999px;
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  color: var(--ink-2);
  line-height: 1.2;
  white-space: nowrap;
  transition: color 175ms ease, font-weight 175ms ease;
}

.am-seg-btn::after {
  border: none;
}

.am-seg-btn.active {
  color: var(--accent-contrast);
  font-weight: 700;
}
</style>

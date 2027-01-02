<template>
  <view class="ph-sys-seg">
    <view
      class="ph-sys-seg-thumb"
      :class="{ 'ph-sys-seg-thumb--uk': modelValue === 'uk' }"
    />
    <button
      type="button"
      class="ph-sys-seg-btn"
      :class="{ active: modelValue === 'us' }"
      @tap="pick('us')"
    >
      美式音标
    </button>
    <button
      type="button"
      class="ph-sys-seg-btn"
      :class="{ active: modelValue === 'uk' }"
      @tap="pick('uk')"
    >
      英式音标
    </button>
  </view>
</template>

<script setup lang="ts">
import type { PhoneticSystem } from "@/utils/pronunciation";

const props = defineProps<{
  modelValue: PhoneticSystem;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: PhoneticSystem];
}>();

function pick(next: PhoneticSystem) {
  if (next === props.modelValue) return;
  emit("update:modelValue", next);
}
</script>

<style scoped>
.ph-sys-seg {
  position: relative;
  display: flex;
  align-items: stretch;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--bg);
  padding: 3px;
  overflow: hidden;
}

.ph-sys-seg-thumb {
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

.ph-sys-seg-thumb--uk {
  transform: translateX(calc(100% + 3px));
}

.ph-sys-seg-btn {
  position: relative;
  z-index: 1;
  flex: 1;
  margin: 0;
  min-height: 36px;
  padding: 8px 10px;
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

.ph-sys-seg-btn::after {
  border: none;
}

.ph-sys-seg-btn.active {
  color: var(--accent-contrast);
  font-weight: 700;
}
</style>
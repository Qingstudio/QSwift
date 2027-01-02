<template>
  <view class="recall-gate-wrap">
    <button
      v-if="enabled && !revealed"
      type="button"
      class="recall-mask"
      aria-label="回忆释义，想好了再点开选项"
      @tap="emit('reveal')"
    >
      <text class="recall-mask-title">回忆释义</text>
      <text class="recall-mask-hint">想好了再点开选项</text>
    </button>
    <view
      class="recall-slot"
      :class="{ 'recall-slot--hidden': enabled && !revealed }"
      :aria-hidden="enabled && !revealed ? 'true' : 'false'"
    >
      <slot />
    </view>
  </view>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    revealed: boolean;
    /** 关时始终展示选项，不显示回忆遮罩 */
    enabled?: boolean;
  }>(),
  { enabled: true }
);

const emit = defineEmits<{
  reveal: [];
}>();
</script>

<style scoped>
.recall-gate-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.recall-mask {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 0;
  margin: 0;
  width: 100%;
  cursor: pointer;
}

.recall-mask::after {
  border: none;
}

.recall-mask-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
}

.recall-mask-hint {
  font-size: 12px;
  color: var(--ink-3);
}

.recall-slot {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.recall-slot--hidden {
  visibility: hidden;
  pointer-events: none;
  user-select: none;
}
</style>
<template>
  <button
    type="button"
    class="icon-frame-btn"
    :aria-label="ariaLabel"
    @tap="$emit('tap')"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
defineProps<{
  ariaLabel: string;
}>();

defineEmits<{
  tap: [];
}>();
</script>

<style scoped>
.icon-frame-btn {
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  margin: 0;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 0;
  cursor: pointer;
}

/* 去除 uni-app button 默认边框与按压灰底，保持图标按钮视觉 */
.icon-frame-btn::after {
  border: none;
}

.icon-frame-btn:active {
  opacity: 0.7;
}
</style>

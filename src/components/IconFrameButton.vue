<template>
  <view
    class="icon-frame-btn"
    role="button"
    :aria-label="ariaLabel"
    @tap="$emit('tap')"
  >
    <slot />
  </view>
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
}

</style>
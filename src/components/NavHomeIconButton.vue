<template>
  <IconFrameButton ariaLabel="返回首页" @tap="$emit('tap')">
    <text class="frame-icon" aria-hidden="true">⌂</text>
  </IconFrameButton>
</template>

<script setup lang="ts">
import IconFrameButton from "@/components/IconFrameButton.vue";

defineEmits<{
  tap: [];
}>();
</script>

<style scoped>
.frame-icon {
  font-size: 19px;
  line-height: 1;
  color: var(--ink);
  font-weight: 400;
}
</style>
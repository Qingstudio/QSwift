<template>
  <svg
    class="app-icon"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'learn'">
      <path d="M12 6.5C10.4 5.1 8.3 4.5 5.5 4.5H3.5v13h2c2.8 0 4.9.6 6.5 2 1.6-1.4 3.7-2 6.5-2h2v-13h-2c-2.8 0-4.9.6-6.5 2Z" />
      <path d="M12 6.5v13" />
    </template>
    <template v-else-if="name === 'rank'">
      <path d="M3 20h18" />
      <path d="M4 20v-5h4v5" />
      <path d="M10 20V6h4v14" />
      <path d="M16 20v-9h4v9" />
    </template>
    <template v-else-if="name === 'chevron'">
      <path d="M9 5l7 7-7 7" />
    </template>
    <template v-else-if="name === 'shield-check'">
      <path d="M12 3l7 2.8v5.4c0 4.2-2.8 7.5-7 9.3-4.2-1.8-7-5.1-7-9.3V5.8L12 3Z" />
      <path d="M9 12l2.1 2.1L15.2 10" />
    </template>
    <template v-else-if="name === 'shield-alert'">
      <path d="M12 3l7 2.8v5.4c0 4.2-2.8 7.5-7 9.3-4.2-1.8-7-5.1-7-9.3V5.8L12 3Z" />
      <path d="M12 8v4.4" />
      <path d="M12 15.6h.01" />
    </template>
  </svg>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    name: "learn" | "rank" | "chevron" | "shield-check" | "shield-alert";
    size?: number;
    strokeWidth?: number;
  }>(),
  {
    size: 20,
    strokeWidth: 1.8,
  }
);
</script>

<style scoped>
.app-icon {
  display: block;
  flex-shrink: 0;
  color: inherit;
}
</style>

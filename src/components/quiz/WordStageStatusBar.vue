<template>
  <view class="badge-row">
    <view
      v-if="label"
      class="status-badge"
      :class="{ 'is-consolidating': requeuePending }"
    >
      <text v-if="isStar" class="badge-star">★</text>
      <text class="badge-text">{{ label }}</text>
    </view>
    <button type="button" class="slow-read-btn" @tap.stop="emit('slow')">慢读</button>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  isStar: boolean;
  requeuePending: boolean;
  stageFeedback: string;
  badgeText: string;
}>();

const emit = defineEmits<{ slow: [] }>();

const label = computed(() => props.stageFeedback || props.badgeText);
</script>

<style scoped>
.badge-row {
  width: 100%;
  height: 24px;
  flex: 0 0 24px;
  margin-bottom: clamp(4px, 1vh, 8px);
  display: flex;
  align-items: center;
  justify-content: flex-start;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--star-bg);
  color: var(--star-ink);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  transition: background-color 0.22s ease, color 0.22s ease;
}

.status-badge.is-consolidating {
  background: var(--star-bg);
  color: var(--ink-2);
  animation: badge-soft-in 0.24s ease;
}

.badge-star {
  color: var(--star);
  font-size: 11px;
}

.badge-text {
  white-space: nowrap;
}

.slow-read-btn {
  margin: 0 0 0 auto;
  flex: 0 0 auto;
  height: 24px;
  padding: 0 11px;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  border: 1px solid var(--hairline);
  background: var(--bg);
  color: var(--ink-2);
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
}

.slow-read-btn::after {
  border: none;
}

@keyframes badge-soft-in {
  from {
    opacity: 0.6;
    transform: translateX(-2px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}
</style>
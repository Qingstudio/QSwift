<template>
  <button type="button" class="wave-btn" :class="{ playing }" @tap="$emit('play')">
    <view class="wave-bars" aria-hidden="true">
      <view
        v-for="i in 5"
        :key="i"
        class="bar"
        :class="{ anim: playing }"
        :style="{ animationDelay: i * 0.08 + 's' }"
      />
    </view>
    <text class="wave-label">{{ playing ? "播放中" : "点击重听" }}</text>
    <view class="rate-pill" @tap.stop="$emit('toggle-rate')">
      {{ rateLabel }}
    </view>
  </button>
</template>

<script setup lang="ts">
defineProps<{
  playing: boolean;
  rateLabel: string;
}>();

defineEmits<{
  play: [];
  "toggle-rate": [];
}>();
</script>

<style scoped>
.wave-btn {
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 18px 24px 14px;
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--surface);
  width: min(100%, 240px);
}

.wave-btn::after {
  border: none;
}

.wave-bars {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 5px;
  height: 36px;
}

.bar {
  width: 4px;
  height: 12px;
  background: var(--ink);
  border-radius: 2px;
  opacity: 0.35;
}

.bar.anim {
  animation: wave-pulse 0.7s ease-in-out infinite alternate;
}

@keyframes wave-pulse {
  from {
    height: 10px;
    opacity: 0.35;
  }
  to {
    height: 32px;
    opacity: 1;
  }
}

.wave-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-2);
}

.rate-pill {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--line);
  font-size: 11px;
  font-weight: 700;
  color: var(--ink);
  background: var(--bg);
}
</style>
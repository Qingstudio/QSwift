<template>
  <view class="memory-slot" :class="{ visible, playing }">
    <button
      type="button"
      class="memory-card"
      :disabled="!visible"
      @tap="emit('play')"
    >
      <view class="memory-body">
        <text class="memory-word">{{ word }}</text>
        <text class="memory-ipa">{{ ipa }}</text>
        <text class="memory-mean">{{ meaning }}</text>
      </view>
      <text class="memory-speaker" aria-hidden="true">🔊</text>
    </button>
  </view>
</template>

<script setup lang="ts">
defineProps<{
  visible: boolean;
  word: string;
  ipa: string;
  meaning: string;
  playing: boolean;
}>();

const emit = defineEmits<{
  play: [];
}>();
</script>

<style scoped>
.memory-slot {
  flex-shrink: 0;
  height: 92px;
  width: 100%;
  max-width: 360px;
  margin: 0 auto 10px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.28s ease;
}

.memory-slot.visible {
  opacity: 1;
  pointer-events: auto;
}

.memory-card {
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 10px 12px 10px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: var(--surface);
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  box-sizing: border-box;
}

.memory-card::after {
  border: none;
}

.memory-card[disabled] {
  opacity: 0;
}

.memory-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.memory-word {
  font-size: 17px;
  font-weight: 800;
  color: var(--ink);
}

.memory-ipa {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.memory-mean {
  font-size: 12px;
  color: var(--ink-2);
}

.memory-speaker {
  flex-shrink: 0;
  font-size: 18px;
  line-height: 1;
  opacity: 0.72;
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.memory-slot.visible.playing .memory-speaker {
  opacity: 1;
  transform: scale(1.08);
}
</style>
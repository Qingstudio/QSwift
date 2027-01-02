<template>
  <view class="quiz-bottom-shell">
    <button
      type="button"
      class="quiz-bottom-btn"
      :class="{
        answered: answered,
        counting: counting,
      }"
      :style="counting ? ({ '--count-ms': durationMs + 'ms' } as Record<string, string>) : undefined"
      @tap="onTap"
    >
      <view
        v-if="counting"
        class="quiz-bottom-fill"
        aria-hidden="true"
      />
      <text class="quiz-bottom-label">{{ label }}</text>
    </button>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  answered: boolean;
  counting: boolean;
  durationMs: number;
}>();

const emit = defineEmits<{
  skip: [];
  next: [];
}>();

const label = computed(() => (props.answered ? "下一题 →" : "跳过"));

function onTap() {
  if (props.answered) {
    emit("next");
  } else {
    emit("skip");
  }
}
</script>

<style scoped>
.quiz-bottom-shell {
  flex-shrink: 0;
  padding-top: 8px;
  padding-bottom: 4px;
}

.quiz-bottom-btn {
  position: relative;
  margin: 0;
  width: 100%;
  height: 50px;
  padding: 0 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--line);
  background: #f3f4f6;
  color: var(--ink-2);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.quiz-bottom-btn::after {
  border: none;
}

.quiz-bottom-btn.answered {
  border: 1.5px solid var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
}

.quiz-bottom-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 0;
  background: rgba(255, 255, 255, 0.28);
  pointer-events: none;
  z-index: 0;
}

.quiz-bottom-btn.counting .quiz-bottom-fill {
  animation: quiz-bottom-fill-grow var(--count-ms, 1500ms) linear forwards;
}

.quiz-bottom-label {
  position: relative;
  z-index: 1;
  font-size: 15px;
  font-weight: 700;
}

@keyframes quiz-bottom-fill-grow {
  from {
    width: 0;
  }
  to {
    width: 100%;
  }
}
</style>
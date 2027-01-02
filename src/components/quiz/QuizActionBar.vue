<template>
  <view class="quiz-action-bar">
    <view v-if="answerPhase === 'unanswered'" class="action-split">
      <button
        v-if="!blindHintOnly"
        type="button"
        class="action-btn secondary"
        @tap="emit('fuzzy')"
      >
        有点模糊
      </button>
      <button
        type="button"
        class="action-btn primary"
        :class="{ 'is-full': blindHintOnly }"
        @tap="emit('give-up')"
      >
        {{ giveUpLabel }}
      </button>
    </view>
    <view v-else class="action-split">
      <button
        type="button"
        class="action-btn secondary"
        @tap="emit('unstable')"
      >
        还不稳 · 重测
      </button>
      <button
        type="button"
        class="action-btn primary"
        @tap="emit('next')"
      >
        下一题 →
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { QuizAnswerPhase } from "@/utils/quizOptionVisual";

defineProps<{
  answerPhase: QuizAnswerPhase;
  giveUpLabel: string;
  blindHintOnly: boolean;
}>();

const emit = defineEmits<{
  fuzzy: [];
  "give-up": [];
  unstable: [];
  next: [];
}>();
</script>

<style scoped>
.quiz-action-bar {
  flex: 0 0 auto;
  width: 100%;
  padding: 10px 16px calc(12px + env(safe-area-inset-bottom));
  background: var(--bg);
  border-top: 1px solid var(--line-soft);
}

.action-split {
  display: flex;
  gap: 10px;
  width: 100%;
  height: 52px;
}

.action-btn {
  flex: 0 0 42%;
  height: 52px;
  margin: 0;
  padding: 0 8px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  line-height: 52px;
  white-space: nowrap;
}

.action-btn::after {
  border: none;
}

.action-btn.primary {
  flex: 1;
  border: 1px solid var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
  font-weight: 700;
}

.action-btn.primary.is-full {
  flex: 1 1 100%;
}

.action-btn.secondary {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
}
</style>

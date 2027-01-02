<template>
  <view class="quiz-action-bar">
    <view
      v-if="answerPhase === 'unanswered' && canUndo"
      class="undo-strip"
    >
      <button type="button" class="undo-btn" @tap="emit('undo')">
        ↩ 撤回上一题
      </button>
    </view>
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
        :class="{ 'is-full': blindHintOnly, 'is-prompting': blindSpellingRevealed }"
        @tap="emit('give-up')"
      >
        {{ giveUpLabel }}
      </button>
    </view>
    <view v-else class="action-split">
      <button
        type="button"
        class="action-btn secondary"
        :disabled="answerPhase === 'correct' && !canSlipCorrect"
        @tap="emit('secondary')"
      >
        {{ secondaryLabel }}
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
import { computed } from "vue";
import type { QuizAnswerPhase } from "@/utils/quizOptionVisual";

const props = withDefaults(
  defineProps<{
    answerPhase: QuizAnswerPhase;
    giveUpLabel: string;
    blindHintOnly: boolean;
    /** 盲听模式已掀开拼写：高亮 giveUp 按钮提示"再点一次看答案" */
    blindSpellingRevealed?: boolean;
    canUndo: boolean;
    /** 答对态是否可"记错了"回滚；从检查点恢复的反馈卡缺少回滚快照时为 false */
    canSlipCorrect?: boolean;
  }>(),
  { canSlipCorrect: true }
);

const emit = defineEmits<{
  fuzzy: [];
  "give-up": [];
  secondary: [];
  undo: [];
  next: [];
}>();

/** 命中态：记错了（回退计数、队尾重测）；答错/看提示态：还不稳（清零重学） */
const secondaryLabel = computed(() =>
  props.answerPhase === "correct" ? "记错了" : "还不稳 · 重测"
);
</script>

<style scoped>
.quiz-action-bar {
  flex: 0 0 auto;
  width: 100%;
  padding: 10px 16px calc(12px + env(safe-area-inset-bottom));
  background: var(--bg);
  border-top: 1px solid var(--line-soft);
}

.undo-strip {
  display: flex;
  justify-content: flex-start;
  margin-bottom: 6px;
}

.undo-btn {
  margin: 0;
  padding: 0;
  height: 24px;
  line-height: 24px;
  font-size: 12px;
  font-weight: 400;
  color: var(--ink-3);
  background: transparent;
  border: none;
}

.undo-btn::after {
  border: none;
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

/* 盲听掀开拼写后：giveUp 按钮轻微脉冲，提示"再点一次看答案" */
.action-btn.primary.is-prompting {
  animation: giveup-pulse 1.6s ease-in-out infinite;
}

@keyframes giveup-pulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(0, 0, 0, 0.18);
  }
  50% {
    box-shadow: 0 0 0 6px rgba(0, 0, 0, 0.06);
  }
}

.action-btn.secondary {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
}

.action-btn.secondary[disabled] {
  opacity: 0.4;
  pointer-events: none;
}
</style>

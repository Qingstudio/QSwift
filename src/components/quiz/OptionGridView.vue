<template>
  <view class="option-grid">
    <view
      v-for="(opt, i) in options"
      :key="i"
      class="grid-card"
      :class="`is-${states[i]}`"
      @tap="emit('pick', i)"
    >
      <view
        class="grid-letter"
        :class="{
          'is-correct': states[i] === 'correct',
          'is-wrong': states[i] === 'wrong',
        }"
      >
        <text>{{ states[i] === "wrong" ? "✕" : letters[i] }}</text>
      </view>
      <text
        v-if="states[i] === 'correct'"
        class="grid-feedback-pill"
      >✓ 回答正确</text>
      <text
        v-else-if="states[i] === 'wrong'"
        class="grid-feedback-pill is-wrong"
      >✕ 回答有误</text>
      <view class="grid-content">
        <text v-if="opt.pos" class="grid-pos">{{ opt.pos }}</text>
        <text class="grid-meaning">{{ opt.meaning }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { OptionDisplayState } from "@/utils/quizOptionLayout";
import type { QuizOptionItem } from "./OptionListView.vue";

withDefaults(
  defineProps<{
    options: QuizOptionItem[];
    states: OptionDisplayState[];
    letters: readonly string[];
    showDesktopKeyHint?: boolean;
  }>(),
  {
    showDesktopKeyHint: false,
  }
);

const emit = defineEmits<{
  pick: [index: number];
}>();
</script>

<style scoped>
.option-grid {
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(2, 1fr);
  gap: 12px;
}

.grid-card {
  position: relative;
  min-height: 0;
  padding: 16px 12px;
  background: var(--surface-option);
  border: 1px solid var(--hairline);
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.18s ease, border-color 0.18s ease,
    opacity 0.18s ease;
}

.grid-letter {
  position: absolute;
  top: 11px;
  left: 11px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--option-badge-bg);
  color: var(--option-badge-ink);
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.18s ease, color 0.18s ease;
}

.grid-feedback-pill {
  position: absolute;
  top: 11px;
  right: 10px;
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--hit-border);
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
}

.grid-feedback-pill.is-wrong {
  background: var(--miss-border);
}

.grid-content {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-align: center;
}

.grid-pos {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--option-badge-bg);
  font-size: 11px;
  font-weight: 500;
  color: var(--option-badge-ink);
  line-height: 1.3;
}

.grid-meaning {
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
  line-height: 1.35;
  text-wrap: balance;
  word-break: break-word;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
}

.grid-card.is-correct {
  background: var(--hit-bg);
  border-color: var(--hit-border);
}

.grid-card.is-correct .grid-letter {
  background: var(--hit-border);
  color: #ffffff;
}

.grid-card.is-correct .grid-pos {
  background: var(--hit-pill-bg);
  color: var(--hit-pill-ink);
}

.grid-card.is-correct .grid-meaning {
  color: var(--hit-pill-ink);
}

.grid-card.is-wrong {
  background: var(--miss-bg);
  border-color: var(--miss-border);
}

.grid-card.is-wrong .grid-letter {
  background: var(--miss-border);
  color: #ffffff;
}

.grid-card.is-wrong .grid-pos {
  background: var(--miss-pill-bg);
  color: var(--miss-pill-ink);
}

.grid-card.is-wrong .grid-meaning {
  color: var(--miss-pill-ink);
}

.grid-card.is-muted {
  opacity: 0.5;
}

.grid-card.is-muted .grid-meaning {
  color: var(--ink-3);
}
</style>

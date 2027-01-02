<template>
  <view class="option-list">
    <view
      v-for="(opt, i) in options"
      :key="i"
      class="option-row"
      :class="`is-${states[i]}`"
      @tap="emit('pick', i)"
    >
      <view
        class="option-letter"
        :class="{
          'is-correct': states[i] === 'correct',
          'is-wrong': states[i] === 'wrong',
        }"
      >
        <text v-if="states[i] === 'correct'">✓</text>
        <text v-else-if="states[i] === 'wrong'">✕</text>
        <text v-else>{{ letters[i] }}</text>
      </view>
      <text v-if="opt.pos" class="option-pos">{{ opt.pos }}</text>
      <text class="option-meaning">{{ opt.meaning }}</text>
      <text
        v-if="states[i] === 'correct'"
        class="option-result-pill"
      >回答正确</text>
      <text
        v-else-if="states[i] === 'wrong'"
        class="option-result-pill is-wrong"
      >回答有误</text>
      <text
        v-else-if="states[i] === 'muted' && distractorWords[i]"
        class="option-source"
      >({{ distractorWords[i] }})</text>
      <text
        v-else-if="showDesktopKeyHint && states[i] === 'default'"
        class="option-kbd"
      >{{ i + 1 }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { OptionDisplayState } from "@/utils/quizOptionLayout";

export interface QuizOptionItem {
  text: string;
  pos: string;
  meaning: string;
  isCorrect: boolean;
}

withDefaults(
  defineProps<{
    options: QuizOptionItem[];
    states: OptionDisplayState[];
    distractorWords: string[];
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
.option-list {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.option-row {
  flex: 1 1 0;
  min-height: 56px;
  width: 100%;
  padding: 0 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--surface-option);
  border: 1px solid var(--hairline);
  border-radius: 13px;
  transition: background-color 0.18s ease, border-color 0.18s ease,
    opacity 0.18s ease;
}

.option-letter {
  flex: 0 0 24px;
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

.option-pos {
  flex: 0 0 auto;
  font-size: 13px;
  font-weight: 400;
  color: var(--ink-3);
  white-space: nowrap;
}

.option-meaning {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.option-result-pill {
  flex: 0 0 auto;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--hit-pill-bg);
  color: var(--hit-pill-ink);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
}

.option-result-pill.is-wrong {
  background: var(--miss-pill-bg);
  color: var(--miss-pill-ink);
}

.option-source {
  flex: 0 0 auto;
  margin-left: auto;
  font-size: 12px;
  color: var(--ink-3);
  white-space: nowrap;
}

.option-kbd {
  flex: 0 0 auto;
  margin-left: auto;
  font-size: 10px;
  color: var(--ink-3);
  opacity: 0.45;
}

.option-row.is-correct {
  background: var(--hit-bg);
  border-color: var(--hit-border);
}

.option-row.is-correct .option-letter {
  background: var(--hit-border);
  color: #ffffff;
  font-size: 13px;
}

.option-row.is-correct .option-pos,
.option-row.is-correct .option-meaning {
  color: var(--hit-pill-ink);
}

.option-row.is-wrong {
  background: var(--miss-bg);
  border-color: var(--miss-border);
}

.option-row.is-wrong .option-letter {
  background: var(--miss-border);
  color: #ffffff;
  font-size: 13px;
}

.option-row.is-wrong .option-pos,
.option-row.is-wrong .option-meaning {
  color: var(--miss-pill-ink);
}

.option-row.is-muted {
  opacity: 0.55;
}

.option-row.is-muted .option-meaning {
  color: var(--ink-3);
}
</style>

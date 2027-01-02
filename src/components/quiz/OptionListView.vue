<template>
  <view class="option-list">
    <button
      v-for="(opt, i) in options"
      :key="i"
      type="button"
      class="option-row"
      :class="`is-${states[i]}`"
      :disabled="states[i] !== 'default'"
      :aria-label="optionAriaLabel(opt, i)"
      @tap="emit('pick', i)"
    >
      <text v-if="captions[i]" class="option-caption">{{ captions[i] }}</text>
      <text v-if="opt.pos" class="option-pos">{{ opt.pos }}</text>
      <text class="option-meaning">{{ opt.meaning }}</text>
      <text
        v-if="states[i] === 'muted' && distractorWords[i]"
        class="option-source"
      >({{ distractorWords[i] }})</text>
      <text
        v-else-if="showDesktopKeyHint && states[i] === 'default'"
        class="option-kbd"
      >{{ i + 1 }}</text>
    </button>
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
    captions?: string[];
    distractorWords: string[];
    showDesktopKeyHint?: boolean;
  }>(),
  {
    showDesktopKeyHint: false,
    captions: () => [],
  }
);

const emit = defineEmits<{
  pick: [index: number];
}>();

function optionAriaLabel(opt: QuizOptionItem, index: number): string {
  const n = index + 1;
  return `选项 ${n}：${opt.meaning || opt.text}`;
}
</script>

<style scoped>
.option-list {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: clamp(8px, 1.4vh, 10px);
}

.option-row {
  width: 100%;
  text-align: left;
  border: none;
  font: inherit;
  cursor: pointer;
}

.option-row::after {
  border: none;
}

.option-row[disabled] {
  cursor: default;
}

.option-row {
  flex: 1 1 0;
  min-height: clamp(46px, 7.2vh, 56px);
  width: 100%;
  padding: 0 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  background: var(--surface-option);
  border: 1px solid var(--hairline);
  border-radius: 13px;
  transition: background-color 0.18s ease, border-color 0.18s ease,
    opacity 0.18s ease;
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

.option-caption {
  flex: 0 0 100%;
  width: 100%;
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-3);
  text-align: left;
  margin-bottom: -4px;
}

.option-row.is-reveal {
  background: var(--surface);
  border-color: var(--ink);
  border-style: dashed;
}

.option-row.is-reveal .option-meaning {
  font-weight: 700;
}

.option-row.is-correct {
  background: var(--hit-bg);
  border-color: var(--hit-border);
}

.option-row.is-correct .option-pos,
.option-row.is-correct .option-meaning {
  color: var(--hit-pill-ink);
}

.option-row.is-wrong {
  background: var(--miss-bg);
  border-color: var(--miss-border);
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

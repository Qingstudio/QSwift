<template>
  <view class="option-grid">
    <view
      v-for="(opt, i) in options"
      :key="i"
      class="grid-card"
      :class="`is-${states[i]}`"
      @tap="emit('pick', i)"
    >
      <view class="grid-content">
        <text v-if="captions[i]" class="grid-caption">{{ captions[i] }}</text>
        <text v-if="opt.pos" class="grid-pos">{{ opt.pos }}</text>
        <text class="grid-meaning">{{ opt.meaning }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { withDefaults } from "vue";
import type { OptionDisplayState } from "@/utils/quizOptionLayout";
import type { QuizOptionItem } from "./OptionListView.vue";

withDefaults(
  defineProps<{
    options: QuizOptionItem[];
    states: OptionDisplayState[];
    captions?: string[];
  }>(),
  { captions: () => [] }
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
  gap: clamp(8px, 1.4vh, 12px);
}

.grid-card {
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

.grid-content {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  text-align: center;
}

.grid-pos {
  font-size: 11px;
  font-weight: 400;
  color: var(--ink-3);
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

.grid-caption {
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-3);
  margin-bottom: 2px;
}

.grid-card.is-reveal {
  background: var(--surface);
  border-color: var(--ink);
  border-style: dashed;
}

.grid-card.is-correct {
  background: var(--hit-bg);
  border-color: var(--hit-border);
}

.grid-card.is-correct .grid-pos {
  color: var(--hit-pill-ink);
}

.grid-card.is-correct .grid-meaning {
  color: var(--hit-pill-ink);
}

.grid-card.is-wrong {
  background: var(--miss-bg);
  border-color: var(--miss-border);
}

.grid-card.is-wrong .grid-pos {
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

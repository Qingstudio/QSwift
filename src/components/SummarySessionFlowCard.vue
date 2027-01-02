<template>
  <view v-if="session" class="flow-card">
    <text class="flow-title">本轮背诵</text>
    <view class="flow-metrics">
      <view class="flow-metric">
        <text class="flow-metric-val">{{ session.total_count }}</text>
        <text class="flow-metric-label">完成词数</text>
      </view>
      <view class="flow-metric">
        <text class="flow-metric-val">{{ firstCorrectLabel }}</text>
        <text class="flow-metric-label">首次正确率</text>
      </view>
      <view class="flow-metric">
        <text class="flow-metric-val">{{ durationLabel }}</text>
        <text class="flow-metric-label">总耗时</text>
      </view>
    </view>

    <view v-if="wrongRows.length > 0" class="flow-miss-block">
      <text class="flow-miss-title">本组首次答错 · {{ wrongRows.length }} 词</text>
      <view
        v-for="row in wrongRows"
        :key="row.word.id"
        class="flow-miss-row"
        @tap="emit('play', row.word)"
      >
        <view class="flow-miss-main">
          <text class="flow-miss-en">{{ row.word.word }}</text>
          <text class="flow-miss-zh">{{ row.word.meaning }}</text>
        </view>
        <text class="flow-miss-play">▶</text>
      </view>
      <text class="flow-miss-hint">点击词条播放发音，释义已展开</text>
    </view>
    <view v-else class="flow-clean">
      <text>本组首次作答全部正确</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { VocabStudySession } from "@/core/studySessionTypes";
import type { WordItem } from "@/core/types";
import {
  formatFirstCorrectRate,
  formatStudyDurationMs,
} from "@/utils/studySessionDisplay";

const props = defineProps<{
  session: VocabStudySession | null;
  wordsById: Map<string, WordItem>;
}>();

const emit = defineEmits<{
  play: [WordItem];
}>();

const firstCorrectLabel = computed(() =>
  props.session
    ? formatFirstCorrectRate(props.session.correct_count, props.session.total_count)
    : "—"
);

const durationLabel = computed(() =>
  props.session ? formatStudyDurationMs(props.session.duration_ms) : "—"
);

const wrongRows = computed(() => {
  const sess = props.session;
  if (!sess) return [];
  return sess.items
    .filter((i) => i.first_outcome === "incorrect")
    .map((i) => {
      const word = props.wordsById.get(i.word_id);
      return word ? { word, attempt_count: i.attempt_count } : null;
    })
    .filter((x): x is { word: WordItem; attempt_count: number } => x != null);
});
</script>

<style scoped>
.flow-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  margin-bottom: 14px;
}

.flow-title {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink);
  margin-bottom: 12px;
  display: block;
}

.flow-metrics {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.flow-metric {
  flex: 1;
  min-width: 0;
  padding: 10px 8px;
  border: 1px solid var(--line-soft);
  border-radius: var(--radius-sm);
  background: var(--bg);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.flow-metric-val {
  font-size: 16px;
  font-weight: 800;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.flow-metric-label {
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-3);
}

.flow-miss-block {
  border-top: 1px solid var(--line-soft);
  padding-top: 10px;
}

.flow-miss-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-2);
  margin-bottom: 8px;
  display: block;
}

.flow-miss-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line-soft);
}

.flow-miss-row:last-of-type {
  border-bottom: none;
}

.flow-miss-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.flow-miss-en {
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
}

.flow-miss-zh {
  font-size: 12px;
  color: var(--ink-2);
  line-height: 1.35;
}

.flow-miss-play {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-3);
  flex-shrink: 0;
}

.flow-miss-hint {
  display: block;
  margin-top: 6px;
  font-size: 10px;
  color: var(--ink-3);
}

.flow-clean {
  border-top: 1px solid var(--line-soft);
  padding-top: 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
  text-align: center;
}
</style>
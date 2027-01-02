<template>
  <view class="rank-card coverage-card">
    <view class="card-head">
      <text class="card-caption">各词库覆盖率</text>
      <text v-if="!loading" class="card-meta">{{ decks.length }} 个词库</text>
    </view>

    <view v-if="loading" class="loading-row">正在统计词库进度…</view>
    <view v-else class="deck-list">
      <view
        v-for="deck in decks"
        :key="deck.deckId"
        class="deck-row"
        role="button"
        :aria-label="`切换到 ${deck.name}`"
        @tap="emit('select', deck.deckId)"
      >
        <view class="deck-row-top">
          <view class="deck-name-wrap">
            <text class="deck-name">{{ deck.name }}</text>
            <text v-if="deck.deckId === currentDeckId" class="deck-current">
              当前
            </text>
          </view>
          <text class="deck-count">
            {{ deck.mastered }} / {{ deck.total }} 词
          </text>
        </view>
        <view class="deck-track">
          <view class="deck-fill" :style="{ width: deck.percent + '%' }" />
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { DeckCoverageStat } from "@/utils/rankCalculator";

defineProps<{
  decks: DeckCoverageStat[];
  currentDeckId: string;
  loading: boolean;
}>();

const emit = defineEmits<{
  select: [deckId: string];
}>();
</script>

<style scoped>
.rank-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 17px 18px 8px;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 4px;
}

.card-caption {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink);
  line-height: 1.3;
}

.card-meta {
  font-size: 11px;
  color: var(--ink-3);
  flex-shrink: 0;
}

.loading-row {
  padding: 16px 0 14px;
  font-size: 12px;
  color: var(--ink-3);
}

.deck-list {
  display: flex;
  flex-direction: column;
}

.deck-row {
  padding: 11px 0 12px;
  border-top: 1px solid var(--line-soft);
}

.deck-row:first-child {
  border-top: none;
}

.deck-row:active {
  opacity: 0.72;
}

.deck-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.deck-name-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.deck-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.deck-current {
  flex-shrink: 0;
  font-size: 9px;
  font-weight: 700;
  line-height: 1.2;
  padding: 2px 5px;
  border-radius: 4px;
  background: var(--ink);
  color: var(--surface);
}

.deck-count {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.deck-track {
  margin-top: 8px;
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: var(--surface-muted);
  overflow: hidden;
}

.deck-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
  transition: width 0.3s ease;
}
</style>

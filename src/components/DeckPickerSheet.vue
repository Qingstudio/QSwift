<template>
  <view v-if="open" class="deck-sheet-root" @tap="emit('close')">
    <view class="deck-sheet-backdrop" />
    <view class="deck-sheet-panel" @tap.stop>
      <view class="sheet-head">
        <view class="sheet-head-text">
          <text class="sheet-title">选择词库</text>
          <text class="sheet-sub">四包渐进 · 进度按词目全局共享</text>
        </view>
        <button type="button" class="sheet-close" @tap.stop="emit('close')">关闭</button>
      </view>

      <scroll-view scroll-y class="deck-scroll">
        <view
          v-for="deck in stats"
          :key="deck.id"
          class="deck-card"
          :class="{ current: deck.id === currentDeckId }"
        >
          <view class="deck-top" @tap="onPick(deck)">
            <view class="deck-name-line">
              <text class="deck-name">{{ deck.name }}</text>
              <text v-if="deck.tier" class="deck-tier">{{ tierLabel(deck.tier) }}</text>
              <text v-if="deck.id === currentDeckId" class="deck-current-tag">当前</text>
            </view>
            <text v-if="deck.description" class="deck-desc">{{ deck.description }}</text>
          </view>
          <view class="deck-progress-row">
            <view class="deck-track">
              <view class="deck-fill" :style="{ width: percent(deck) + '%' }" />
            </view>
            <text class="deck-count">
              <template v-if="deck.loading">加载中…</template>
              <template v-else>{{ deck.mastered }} / {{ deck.totalCount }} 词</template>
            </text>
          </view>
          <view class="deck-foot">
            <text class="deck-total">共 {{ deck.totalCount }} 词 · 已掌握 {{ percent(deck) }}%</text>
            <button type="button" class="deck-pick-btn" @tap.stop="onPick(deck)">
              {{ deck.id === currentDeckId ? "继续学习" : "切换" }}
            </button>
          </view>
        </view>
      </scroll-view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { listDecks, loadDeck } from "@/adapters/deck/loadDeck";
import type { DeckListItem } from "@/adapters/deck/types";
import { findProgressForWord } from "@/core/storage";
import type { WordProgress } from "@/core/types";

interface DeckStat extends DeckListItem {
  mastered: number;
  loading: boolean;
}

const props = defineProps<{
  open: boolean;
  currentDeckId: string;
  progress: WordProgress[];
}>();

const emit = defineEmits<{
  close: [];
  select: [deckId: string];
}>();

const stats = ref<DeckStat[]>([]);

function tierLabel(tier: string): string {
  switch (tier) {
    case "cet4_core":
      return "高频";
    case "cet4_full":
      return "全量";
    case "cet6_inc":
      return "增量";
    case "cet6_full":
      return "完整";
    default:
      return "";
  }
}

function percent(deck: DeckStat): number {
  if (!deck.totalCount) return 0;
  return Math.min(100, Math.round((deck.mastered / deck.totalCount) * 100));
}

function masteredFor(progress: WordProgress[], word: { id: string; word: string; lemma?: string }): boolean {
  const byKey = findProgressForWord(progress, word) ??
    progress.find((p) => p.wordId === word.id);
  return byKey?.pool === 1;
}

async function refreshStats() {
  const decks = listDecks();
  stats.value = decks.map((d) => ({ ...d, mastered: 0, loading: true }));
  await Promise.all(
    decks.map(async (d, index) => {
      try {
        const pack = await loadDeck(d.id);
        const mastered = pack.words.reduce(
          (n, w) => n + (masteredFor(props.progress, w) ? 1 : 0),
          0
        );
        stats.value[index] = {
          ...stats.value[index],
          totalCount: pack.words.length,
          mastered,
          loading: false,
        };
      } catch {
        stats.value[index] = { ...stats.value[index], loading: false };
      }
    })
  );
}

watch(
  () => props.open,
  (v) => {
    if (v) void refreshStats();
  },
  { immediate: true }
);

function onPick(deck: DeckStat) {
  if (deck.loading) return;
  emit("select", deck.id);
  emit("close");
}
</script>

<style scoped>
.deck-sheet-root {
  position: absolute;
  inset: 0;
  z-index: 70;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.deck-sheet-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(17, 17, 17, 0.3);
  animation: fade-in 0.16s ease;
}

.deck-sheet-panel {
  position: relative;
  max-height: 82%;
  display: flex;
  flex-direction: column;
  border-radius: 18px 18px 0 0;
  border-top: 1px solid var(--line);
  background: var(--surface);
  box-shadow: 0 -12px 34px rgba(0, 0, 0, 0.16);
  padding: 14px 16px calc(14px + env(safe-area-inset-bottom));
  animation: slide-up 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
}

.sheet-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line-soft);
  flex-shrink: 0;
}

.sheet-head-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sheet-title {
  font-size: 15px;
  font-weight: 800;
  color: var(--ink);
}

.sheet-sub {
  font-size: 11px;
  color: var(--ink-3);
}

.sheet-close {
  margin: 0;
  padding: 5px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink-2);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
}

.sheet-close::after {
  border: none;
}

.deck-scroll {
  flex: 1;
  min-height: 0;
  max-height: 64vh;
  padding-top: 10px;
}

.deck-card {
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: var(--surface);
  padding: 11px 12px 10px;
  margin-bottom: 10px;
}

.deck-card.current {
  border-color: var(--ink);
  box-shadow: inset 3px 0 0 var(--ink);
}

.deck-top {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.deck-name-line {
  display: flex;
  align-items: center;
  gap: 6px;
}

.deck-name {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink);
}

.deck-tier {
  font-size: 9px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 3px;
  border: 1px solid var(--line);
  color: var(--ink-2);
}

.deck-current-tag {
  font-size: 9px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 3px;
  background: var(--ink);
  color: var(--surface);
}

.deck-desc {
  font-size: 11px;
  color: var(--ink-3);
  line-height: 1.4;
}

.deck-progress-row {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.deck-track {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: var(--surface-muted);
  border: 1px solid var(--line);
  overflow: hidden;
}

.deck-fill {
  height: 100%;
  background: var(--ink);
  transition: width 0.3s ease;
}

.deck-count {
  font-size: 11px;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.deck-foot {
  margin-top: 7px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.deck-total {
  font-size: 10px;
  color: var(--ink-3);
}

.deck-pick-btn {
  margin: 0;
  padding: 4px 10px;
  border: 1px solid var(--ink);
  border-radius: var(--radius-sm);
  background: var(--ink);
  color: var(--surface);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
}

.deck-card.current .deck-pick-btn {
  background: transparent;
  color: var(--ink);
}

.deck-pick-btn::after {
  border: none;
}

@keyframes slide-up {
  from {
    transform: translateY(26px);
    opacity: 0.3;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>

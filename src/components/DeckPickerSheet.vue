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
        <view class="import-entry" @tap="emit('open-import')">
          <view class="import-entry-text">
            <text class="import-entry-title">从文本导入词单</text>
            <text class="import-entry-sub">粘贴外刊 / 文章，本地生成本地专属词单</text>
          </view>
          <text class="import-entry-arrow">＋</text>
        </view>

        <view
          v-for="deck in stats"
          :key="deck.id"
          class="deck-card"
          :class="{ current: deck.id === currentDeckId }"
        >
          <view class="deck-top" @tap="onPick(deck)">
            <view class="deck-name-line">
              <text class="deck-name">{{ deck.name }}</text>
              <text v-if="isCustomDeckId(deck.id)" class="deck-tier">自定义</text>
              <text v-else-if="deck.tier" class="deck-tier">{{ tierLabel(deck.tier) }}</text>
              <text v-if="deck.id === currentDeckId" class="deck-current-tag">当前</text>
            </view>
            <text v-if="deck.description" class="deck-desc">{{ deck.description }}</text>
          </view>
          <view class="deck-progress-row">
            <view class="deck-track">
              <view class="deck-fill" :style="{ width: percent(deck) + '%' }" />
            </view>
            <text class="deck-count">
              <template v-if="deck.loading">统计中…</template>
              <template v-else>{{ deck.mastered }} / {{ deck.totalCount }} 词</template>
            </text>
          </view>
          <view class="deck-foot">
            <text class="deck-total">
              共 {{ deck.totalCount }} 词 · 已掌握 {{ deck.loading ? "—" : percent(deck) }}%
            </text>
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
import { isCustomDeckId } from "@/core/constants";
import { getStorageIO } from "@/state/appStorage";
import type { DeckListItem } from "@/adapters/deck/types";
import { normalizeLemma } from "@/core/storage";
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
  "open-import": [];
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

/** 按 progress 数组引用缓存各词库已掌握数；进度更新后引用变化自动失效 */
const statsCache = new WeakMap<WordProgress[], Map<string, number>>();
let refreshGen = 0;

function buildMasteredSet(progress: WordProgress[]): Set<string> {
  const set = new Set<string>();
  for (const p of progress) {
    if (p.pool === 1) set.add(normalizeLemma(p.wordId));
  }
  return set;
}

function isMastered(set: Set<string>, word: { id: string; word: string; lemma?: string }): boolean {
  return set.has(normalizeLemma(word.lemma || word.word)) || set.has(word.id);
}

function setDeckStat(deckId: string, mastered: number, loading: boolean) {
  const idx = stats.value.findIndex((d) => d.id === deckId);
  if (idx >= 0) stats.value[idx] = { ...stats.value[idx], mastered, loading };
}

async function refreshStats() {
  const gen = ++refreshGen;
  const decks = listDecks(getStorageIO());
  const progress = props.progress;
  let cached = statsCache.get(progress);
  if (!cached) {
    cached = new Map<string, number>();
    statsCache.set(progress, cached);
  }
  const cache = cached;
  // 先用静态词数秒开面板，再按「当前词库优先、其余串行」补齐掌握数
  stats.value = decks.map((d) => ({
    ...d,
    mastered: cache.get(d.id) ?? 0,
    loading: !cache.has(d.id),
  }));
  const masteredSet = buildMasteredSet(progress);
  const order = [
    ...decks.filter((d) => d.id === props.currentDeckId),
    ...decks.filter((d) => d.id !== props.currentDeckId),
  ];
  for (const d of order) {
    if (gen !== refreshGen) return;
    const hit = cache.get(d.id);
    if (hit !== undefined) {
      setDeckStat(d.id, hit, false);
      continue;
    }
    try {
      const pack = await loadDeck(d.id);
      if (gen !== refreshGen) return;
      const mastered = pack.words.reduce(
        (n, w) => n + (isMastered(masteredSet, w) ? 1 : 0),
        0
      );
      cache.set(d.id, mastered);
      setDeckStat(d.id, mastered, false);
    } catch {
      if (gen !== refreshGen) return;
      setDeckStat(d.id, 0, false);
    }
    // 让出主线程，避免连续解析大包阻塞切换与点击
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

watch(
  () => props.open,
  (v) => {
    if (v) void refreshStats();
    else refreshGen += 1;
  },
  { immediate: true }
);

function onPick(deck: DeckStat) {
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

.import-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 12px;
  margin-bottom: 10px;
  border: 1px dashed var(--line);
  border-radius: var(--radius-md);
  background: var(--surface-muted);
}

.import-entry-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
}

.import-entry-title {
  font-size: 13px;
  font-weight: 800;
  color: var(--ink);
}

.import-entry-sub {
  font-size: 10px;
  color: var(--ink-3);
  line-height: 1.35;
}

.import-entry-arrow {
  font-size: 18px;
  font-weight: 300;
  color: var(--accent);
  line-height: 1;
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
  background: var(--accent);
  color: var(--accent-contrast);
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
  background: var(--accent);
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
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--accent-contrast);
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

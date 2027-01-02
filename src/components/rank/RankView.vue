<template>
  <view class="rank-view">
    <GlobalAssetCard
      :count="globalMastered"
      :manual-count="globalManual"
      :loading="loading"
    />

    <RankTierCard
      :rank="rankState"
      :spot-check-due="spotCheckDueCount"
      @spot-check="emit('goSpotCheck')"
    />

    <DeckCoverageCard
      :decks="coverage"
      :current-deck-id="currentDeckId"
      :loading="loading"
      @select="emit('selectDeck', $event)"
    />

    <LeaderboardCard :rows="leaderboardRows" :loading="boardLoading" />
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { listDecks, loadDeck } from "@/adapters/deck/loadDeck";
import {
  composeLeaderboard,
  getLeaderboardSource,
  type LeaderboardRow,
  type LeaderboardSnapshot,
} from "@/adapters/leaderboard";
import type { WordItem, WordProgress } from "@/core/types";
import {
  calcRankState,
  computeVocabularyOverview,
  type DeckWordSource,
} from "@/utils/rankCalculator";
import GlobalAssetCard from "./GlobalAssetCard.vue";
import RankTierCard from "./RankTierCard.vue";
import DeckCoverageCard from "./DeckCoverageCard.vue";
import LeaderboardCard from "./LeaderboardCard.vue";

const props = defineProps<{
  progress: WordProgress[];
  currentDeckId: string;
  spotCheckDueCount: number;
}>();

const emit = defineEmits<{
  selectDeck: [deckId: string];
  goSpotCheck: [];
}>();

const deckSources = ref<DeckWordSource[]>([]);
const loading = ref(true);

const boardSnapshot = ref<LeaderboardSnapshot | null>(null);
const boardLoading = ref(true);

const overview = computed(() =>
  computeVocabularyOverview(props.progress, deckSources.value)
);
const globalMastered = computed(() => overview.value.globalMastered);
const globalManual = computed(() => overview.value.globalManual);
const coverage = computed(() => overview.value.coverage);
const rankState = computed(() => calcRankState(globalMastered.value));

const leaderboardRows = computed<LeaderboardRow[]>(() => {
  const snapshot = boardSnapshot.value;
  if (!snapshot) {
    return [];
  }
  const existing = snapshot.entries.find(
    (entry) => entry.id === snapshot.currentUserId
  );
  return composeLeaderboard(snapshot, {
    id: snapshot.currentUserId,
    nickname: existing?.nickname ?? "我",
    totalWords: globalMastered.value,
  });
});

async function loadDeckSources() {
  const catalog = listDecks();
  const loaded = await Promise.all(
    catalog.map(async (meta): Promise<DeckWordSource> => {
      try {
        const pack = await loadDeck(meta.id);
        return { deckId: meta.id, name: meta.name, words: pack.words };
      } catch {
        return {
          deckId: meta.id,
          name: meta.name,
          words: [] as WordItem[],
        };
      }
    })
  );
  deckSources.value = loaded;
  loading.value = false;
}

async function loadLeaderboard() {
  try {
    boardSnapshot.value = await getLeaderboardSource().fetchSnapshot();
  } catch {
    boardSnapshot.value = null;
  } finally {
    boardLoading.value = false;
  }
}

onMounted(() => {
  void loadDeckSources();
  void loadLeaderboard();
});
</script>

<style scoped>
.rank-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 16px 24px;
}
</style>

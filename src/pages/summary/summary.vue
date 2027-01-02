<template>
  <DeviceShell>
    <view v-if="baseStats" class="screen-summary">
      <view class="topbar">
        <NavHomeIconButton @tap="goHome" />
        <text class="sum-title">本组验收战报</text>
      </view>
      <view class="summary-wrap">
        <button
          v-if="lastWordSupplementLabel"
          type="button"
          class="last-word-supplement"
          @tap="onLastWordSupplement"
        >
          {{ lastWordSupplementLabel }}
        </button>
        <view v-if="milestoneText" class="milestone-celebrate show">
          {{ milestoneText }}
        </view>
        <SummarySessionFlowCard
          :session="studySession"
          :words-by-id="deckWordsMap"
          @play="onPlayStudyWord"
        />
        <view class="summary-card">
          <view class="summary-title">
            <text>回合掌握快照</text>
            <button
              type="button"
              class="batch-tag linkish"
              @tap="openSlice('group_all')"
            >
              本组 {{ liveStats.groupTotal }} 词 ›
            </button>
          </view>
          <button
            type="button"
            class="sum-row"
            :class="{ disabled: liveStats.masteredCount === 0 }"
            :disabled="liveStats.masteredCount === 0"
            @tap="openSlice('group_mastered')"
          >
            <view class="sum-row-label">
              <text>已掌握（2/2）</text>
              <text
                v-if="liveStats.promoInGroupCount > 0"
                class="sum-sub"
              >
                含本轮新掌握 +{{ liveStats.promoInGroupCount }}
              </text>
            </view>
            <text class="sum-val">{{ liveStats.masteredCount }} 词 ›</text>
          </button>
          <button
            type="button"
            class="sum-row"
            :class="{ disabled: liveStats.consolidateCount === 0 }"
            :disabled="liveStats.consolidateCount === 0"
            @tap="openSlice('group_consolidate')"
          >
            <text>进入跨轮巩固（1/2）</text>
            <text class="sum-val">{{ liveStats.consolidateCount }} 词 ›</text>
          </button>
          <button
            type="button"
            class="sum-row"
            :class="{ disabled: liveStats.freshCount === 0 }"
            :disabled="liveStats.freshCount === 0"
            @tap="openSlice('group_fresh')"
          >
            <text>仍需初记（0/2）</text>
            <text class="sum-val">{{ liveStats.freshCount }} 词 ›</text>
          </button>

          <view class="sum-divider" />

          <button
            type="button"
            class="sum-row"
            :class="{ disabled: liveStats.starredInGroupCount === 0 }"
            :disabled="liveStats.starredInGroupCount === 0"
            @tap="openSlice('group_starred')"
          >
            <text>重点攻坚标记（★）</text>
            <text class="sum-val">{{ liveStats.starredInGroupCount }} 词 ›</text>
          </button>
          <button type="button" class="sum-row" @tap="openDeckMasteredList">
            <text>当前真实掌握总量</text>
            <text class="sum-val">
              {{ masteredTotalLive }} / {{ baseStats.deckTotal }} 词 ›
            </text>
          </button>
        </view>
      </view>
      <view class="sum-actions">
        <button type="button" class="btn-cta" @tap="onNextBatch">
          再来一组 {{ groupSize }} 词 →
        </button>
      </view>
    </view>
    <view v-else class="empty">
      <text>暂无结算数据</text>
      <NavHomeIconButton @tap="goHome" />
    </view>
  </DeviceShell>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import DeviceShell from "@/components/DeviceShell.vue";
import NavHomeIconButton from "@/components/NavHomeIconButton.vue";
import SummarySessionFlowCard from "@/components/SummarySessionFlowCard.vue";
import { playWord, stop as stopAudio } from "@/adapters/audio";
import { usePhoneticSystem } from "@/composables/usePhoneticSystem";
import { loadDeck } from "@/adapters/deck/loadDeck";
import { getLastStudySession } from "@/core/studySessionLog";
import type { WordItem } from "@/core/types";
import { onSummaryReady } from "@/adapters/sync/onSummaryReady";
import { applyProgressChange, getProgressEntry, resetProgressToFresh, scheduleGroup } from "@/core";
import { getLastQuizResult, initQuizSession, type QuizSessionStats } from "@/state/quizSession";
import { getStorageIO, initAppStorage, saveAppStorageRoot } from "@/state/appStorage";
import { setActiveGroup } from "@/state/activeGroup";
import {
  countMasteredInDeck,
  summaryMilestoneBannerText,
} from "@/utils/deckMastered";
import {
  computeGroupReportStats,
  filterGroupWordIdsBySlice,
  sortReportSliceWordIds,
  type ReportListSlice,
} from "@/utils/reportGroupStats";

const baseStats = ref<QuizSessionStats | null>(normalizeResult(getLastQuizResult()));
let summaryHookCalled = false;
const { phoneticSystem } = usePhoneticSystem();

const progressSnapshot = ref(initAppStorage().progress);

const liveStats = computed(() => {
  const s = baseStats.value;
  if (!s) {
    return {
      groupTotal: 0,
      masteredCount: 0,
      consolidateCount: 0,
      freshCount: 0,
      starredInGroupCount: 0,
      promoInGroupCount: 0,
    };
  }
  return computeGroupReportStats({
    progress: progressSnapshot.value,
    groupWordIds: s.groupWordIds,
    promoWordIds: new Set(s.promoWordIds),
  });
});

const masteredTotalLive = computed(() => {
  const s = baseStats.value;
  if (!s) return 0;
  const deckIds = new Set<string>();
  for (const w of deckWordsCache.value) {
    deckIds.add(w.id);
  }
  if (deckIds.size === 0) {
    return s.masteredTotal;
  }
  return countMasteredInDeck(progressSnapshot.value, deckIds);
});

const deckWordsCache = ref<{ id: string }[]>([]);
const studySession = ref(getLastStudySession());

const deckWordsMap = computed(() => {
  const m = new Map<string, WordItem>();
  for (const w of deckWordsFull.value) {
    m.set(w.id, w);
  }
  return m;
});

const deckWordsFull = ref<WordItem[]>([]);

const milestoneText = computed(() =>
  baseStats.value
    ? summaryMilestoneBannerText(
        baseStats.value.masteredBefore,
        masteredTotalLive.value
      )
    : null
);

const groupSize = computed(() => {
  const root = initAppStorage();
  return root.settings.groupSize;
});

const lastWordSupplementLabel = computed(() => {
  const s = baseStats.value;
  if (!s?.lastGroupWordId || !s.lastGroupWord) {
    return "";
  }
  return `最后一词: ${s.lastGroupWord} · 还不稳？点此继续补测`;
});

function normalizeResult(raw: QuizSessionStats | null): QuizSessionStats | null {
  if (!raw) return null;
  return {
    ...raw,
    groupWordIds: raw.groupWordIds ?? [],
    promoWordIds: raw.promoWordIds ?? [],
    scheduleMode: raw.scheduleMode ?? "all",
  };
}

onShow(() => {
  baseStats.value = normalizeResult(getLastQuizResult());
  studySession.value = getLastStudySession();
  const root = initAppStorage();
  progressSnapshot.value = root.progress;
  void refreshDeckWords();

  if (baseStats.value && !summaryHookCalled) {
    summaryHookCalled = true;
    void onSummaryReady(root, getStorageIO()).then((next) => {
      if (next) {
        saveAppStorageRoot(next);
        progressSnapshot.value = next.progress;
      }
    });
  }
});

async function refreshDeckWords() {
  const s = baseStats.value;
  if (!s?.deckId) {
    deckWordsCache.value = [];
    deckWordsFull.value = [];
    return;
  }
  try {
    const pack = await loadDeck(s.deckId);
    deckWordsCache.value = pack.words;
    deckWordsFull.value = pack.words;
  } catch {
    deckWordsCache.value = [];
    deckWordsFull.value = [];
  }
}

function onPlayStudyWord(word: WordItem) {
  void playWord(word, { accent: phoneticSystem.value });
}

function openSlice(slice: ReportListSlice) {
  const s = baseStats.value;
  if (!s) return;
  const root = initAppStorage();
  const wordIds = sortReportSliceWordIds(
    root.progress,
    filterGroupWordIdsBySlice(root.progress, s.groupWordIds, slice),
    slice
  );
  if (wordIds.length === 0) return;
  setActiveGroup({
    deckId: s.deckId,
    mode: s.scheduleMode,
    wordIds,
    source: "report",
    reportSlice: slice,
  });
  uni.navigateTo({ url: "/pages/list/list" });
}

function openDeckMasteredList() {
  uni.navigateTo({
    url: "/pages/browse/browse?from=battle-report&tab=mastered",
  });
}

function goHome() {
  uni.redirectTo({ url: "/pages/index/index" });
}

async function onLastWordSupplement() {
  const s = baseStats.value;
  if (!s?.lastGroupWordId) {
    return;
  }
  const root = initAppStorage();
  const pack = await loadDeck(s.deckId);
  const wordId = s.lastGroupWordId;
  const before = getProgressEntry(root.progress, wordId) ?? null;
  const now = Date.now();
  const fresh = resetProgressToFresh({
    wordId,
    progress: before,
    isStarred: before?.isStarred ?? false,
    now,
    deviceId: root.deviceId,
  });
  const nextRoot = applyProgressChange(root, wordId, () => fresh, now);
  saveAppStorageRoot(nextRoot);
  const masteredBefore = masteredTotalLive.value;
  initQuizSession({
    deckId: s.deckId,
    deckTotal: s.deckTotal,
    masteredBefore,
    wordIds: [wordId],
    words: pack.words,
    progress: nextRoot.progress,
    scheduleMode: s.scheduleMode,
  });
  uni.redirectTo({ url: "/pages/quiz/quiz" });
}

async function onNextBatch() {
  const root = initAppStorage();
  const pack = await loadDeck(root.settings.deckId);
  const now = Date.now();
  const scheduled = scheduleGroup({
    words: pack.words,
    progress: root.progress,
    mode: "all",
    groupSize: root.settings.groupSize,
    now,
  });
  if (scheduled.wordIds.length === 0) {
    uni.showToast({ title: "暂无可用词", icon: "none" });
    return;
  }
  setActiveGroup({
    deckId: root.settings.deckId,
    mode: "all",
    wordIds: scheduled.wordIds,
    source: "home",
  });
  uni.redirectTo({ url: "/pages/list/list" });
}
</script>

<style scoped>
.screen-summary {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: var(--bg);
}

.topbar {
  height: 46px;
  padding: 0 16px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  flex-shrink: 0;
  background: var(--surface);
}

.sum-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
}

.summary-wrap {
  flex: 1;
  padding: 20px 16px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow-y: auto;
}

.last-word-supplement {
  width: 100%;
  margin: 0 0 14px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  border: 1px dashed var(--line);
  background: var(--surface);
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.45;
  text-align: left;
}

.last-word-supplement::after {
  border: none;
}

.milestone-celebrate {
  border: 1.5px solid var(--ink);
  background: var(--ink);
  color: #ffffff;
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  margin-bottom: 14px;
  font-size: 12px;
  font-weight: 700;
  display: none;
  text-align: center;
}

.milestone-celebrate.show {
  display: block;
}

.summary-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  padding: 16px;
}

.summary-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
  font-size: 14px;
  font-weight: 800;
}

.batch-tag {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
}

.batch-tag.linkish {
  border: none;
  background: transparent;
  padding: 4px 0;
  color: var(--ink);
  font-weight: 700;
}

.batch-tag.linkish::after {
  border: none;
}

.sum-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  padding: 10px 0;
  border-bottom: 1px solid var(--line-soft);
  font-size: 13px;
  color: var(--ink);
  border-left: none;
  border-right: none;
  border-top: none;
  background: transparent;
  text-align: left;
  line-height: 1.35;
}

.sum-row::after {
  border: none;
}

.sum-row:last-child {
  border-bottom: none;
}

.sum-row.disabled {
  opacity: 0.45;
}

.sum-row-label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: flex-start;
  flex: 1;
  margin-right: 8px;
}

.sum-sub {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-3);
}

.sum-divider {
  height: 1px;
  background: var(--line);
  margin: 8px 0 4px;
}

.sum-val {
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.sum-actions {
  padding: 12px 16px calc(16px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-shrink: 0;
}

.btn-cta {
  width: 100%;
  height: 58px;
  border: none;
  background: var(--ink);
  color: #fff;
  border-radius: var(--radius-md);
  font-size: 16px;
  font-weight: 700;
}

.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 24px;
}
</style>
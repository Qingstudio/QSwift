<template>
  <DeviceShell>
    <view class="screen-history">
      <view class="topbar">
        <NavHomeIconButton @tap="goHome" />
        <text class="history-title">学习记录</text>
        <text v-if="sessions.length > 0" class="topbar-count">
          {{ sessions.length }} 次
        </text>
      </view>
      <view class="history-wrap">
        <view v-if="sessions.length === 0" class="history-empty">
          <text class="history-empty-main">还没有学习记录</text>
          <text class="history-empty-sub">
            完成一组验收后，这里会留下每次战报流水
          </text>
        </view>
        <view
          v-for="row in listRows"
          :key="row.session.id"
          class="session-card"
        >
          <view
            class="session-row"
            @tap="toggleExpand(row.session.id)"
          >
            <view class="session-main">
              <text class="session-time">{{ row.timeLabel }}</text>
              <text class="session-stat">{{ row.statLabel }}</text>
            </view>
            <text class="session-chevron">
              {{ expandedId === row.session.id ? "▾" : "›" }}
            </text>
          </view>
          <view
            v-if="expandedId === row.session.id"
            class="session-detail"
          >
            <view class="detail-head">
              <text>首次作答明细</text>
              <text v-if="decksLoading" class="detail-loading">
                词文加载中…
              </text>
            </view>
            <view
              v-for="item in detailRows(row.session)"
              :key="item.wordId"
              class="detail-row"
            >
              <text
                class="detail-mark"
                :class="{ miss: item.firstOutcome === 'incorrect' }"
              >
                {{ item.firstOutcome === "correct" ? "✓" : "✕" }}
              </text>
              <view class="detail-word">
                <text class="detail-en">{{ item.wordText }}</text>
                <text v-if="item.meaning" class="detail-zh">
                  {{ item.meaning }}
                </text>
              </view>
              <text v-if="item.attemptCount > 1" class="detail-attempts">
                答 {{ item.attemptCount }} 次
              </text>
            </view>
          </view>
        </view>
      </view>
    </view>
  </DeviceShell>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import DeviceShell from "@/components/DeviceShell.vue";
import NavHomeIconButton from "@/components/NavHomeIconButton.vue";
import { listDecks, loadDeck } from "@/adapters/deck/loadDeck";
import { loadStudySessions } from "@/core/studySessionLog";
import type { VocabStudySession } from "@/core/studySessionTypes";
import type { WordItem } from "@/core/types";
import { getStorageIO, initAppStorage } from "@/state/appStorage";
import {
  buildSessionDetailRows,
  buildSessionListItem,
  sortSessionsByCompletedDesc,
} from "@/utils/studySessionHistory";

const sessions = ref<VocabStudySession[]>([]);
const wordsById = ref<Map<string, WordItem>>(new Map());
const expandedId = ref<string | null>(null);
const decksLoading = ref(false);

/** 词包只加载一轮（loadDeck 自带进程内缓存，再次进入零成本），onShow 仅刷新流水 */
let deckWordsStarted = false;

onShow(() => {
  sessions.value = sortSessionsByCompletedDesc(loadStudySessions(getStorageIO()));
  if (!deckWordsStarted) {
    deckWordsStarted = true;
    void loadAllDeckWords();
  }
});

async function loadAllDeckWords() {
  decksLoading.value = true;
  try {
    const currentDeckId = initAppStorage().settings.deckId;
    const others = listDecks().map((d) => d.id).filter((id) => id !== currentDeckId);
    // 当前词库优先（最近会话大概率属于它），其余串行合并，进度随到随渲染
    for (const deckId of [currentDeckId, ...others]) {
      if (!deckId) continue;
      try {
        const pack = await loadDeck(deckId);
        const merged = new Map(wordsById.value);
        for (const w of pack.words) {
          merged.set(w.id, w);
        }
        wordsById.value = merged;
      } catch {
        // 词包不可用时明细行回退 word_id 展示
      }
    }
  } finally {
    decksLoading.value = false;
  }
}

const listRows = computed(() =>
  sessions.value.map((s) => buildSessionListItem(s, Date.now()))
);

function detailRows(session: VocabStudySession) {
  return buildSessionDetailRows(session, wordsById.value);
}

function toggleExpand(sessionId: string) {
  expandedId.value = expandedId.value === sessionId ? null : sessionId;
}

function goHome() {
  // 与战报/列表页一致：回首页统一 reLaunch，避免页面栈残留
  uni.reLaunch({ url: "/pages/index/index" });
}
</script>

<style scoped>
.screen-history {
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

.history-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
  flex: 1;
  min-width: 0;
}

.topbar-count {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-3);
}

.history-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px 24px;
  box-sizing: border-box;
}

.history-empty {
  padding: 64px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.history-empty-main {
  font-size: 14px;
  font-weight: 700;
  color: var(--ink-2);
}

.history-empty-sub {
  font-size: 12px;
  color: var(--ink-3);
  text-align: center;
  line-height: 1.5;
}

.session-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  margin-bottom: 10px;
  overflow: hidden;
}

.session-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
}

.session-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.session-time {
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
}

.session-stat {
  font-size: 12px;
  font-weight: 500;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}

.session-chevron {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-3);
  flex-shrink: 0;
}

.session-detail {
  border-top: 1px solid var(--line-soft);
  padding: 4px 14px 10px;
}

.detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 0 4px;
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-3);
}

.detail-loading {
  font-weight: 500;
}

.detail-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px solid var(--line-soft);
}

.detail-row:last-of-type {
  border-bottom: none;
}

.detail-mark {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink);
  flex-shrink: 0;
  width: 16px;
}

.detail-mark.miss {
  color: var(--ink-3);
}

.detail-word {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.detail-en {
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
}

.detail-zh {
  font-size: 11px;
  color: var(--ink-2);
  line-height: 1.35;
}

.detail-attempts {
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-3);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}
</style>

<template>
  <DeviceShell>
    <view class="screen-browse">
      <view class="topbar">
        <NavHomeIconButton v-if="entryFrom === 'home'" @tap="goBack" />
        <button v-else type="button" class="nav-back" @tap="goBack">← 战报</button>
        <text class="topbar-title">{{ deckName }}</text>
        <text class="topbar-count">{{ filteredRows.length }} 词</text>
      </view>

      <view class="filter-panel">
        <view class="search-star-row">
          <view class="search-field-wrap">
            <input
              v-model="query"
              class="search-input"
              type="text"
              confirm-type="search"
              placeholder="搜索英文或中文释义"
            />
            <button v-if="query" type="button" class="search-clear" @tap="query = ''">
              清除
            </button>
          </view>
          <button
            type="button"
            class="star-filter-btn"
            :class="{ active: starredOnly }"
            @tap="toggleStarredOnly"
          >
            <text class="chip-label">★ 星标</text>
            <view class="chip-sep" />
            <text class="chip-count">{{ starredCount }}</text>
          </button>
        </view>

        <view class="chip-row">
          <view
            v-for="tab in statusTabs"
            :key="tab.key"
            class="chip"
            :class="{ active: statusFilter === tab.key }"
            @tap="statusFilter = tab.key"
          >
            <text class="chip-label">{{ tab.label }}</text>
            <view class="chip-sep" />
            <text class="chip-count">{{ tab.count }}</text>
          </view>
        </view>
      </view>

      <view v-if="canStartFilteredGroup" class="batch-bar">
        <text class="batch-info">{{ batchInfoText }}</text>
        <button type="button" class="batch-btn" @tap="startFilteredGroup">开组专练 →</button>
      </view>

      <scroll-view scroll-y class="list-scroll">
        <view v-if="loadError" class="empty-state">
          <text>词库加载失败</text>
          <button type="button" class="retry-btn" @tap="reloadBrowseDeck">重新加载</button>
        </view>
        <view v-else-if="visibleRows.length === 0" class="empty-state">
          <text>当前筛选下暂无词条</text>
        </view>
        <view
          v-for="row in visibleRows"
          :key="row.word.id"
          class="word-row"
          @tap="onPlay(row.word)"
        >
          <view class="word-main">
            <view class="word-line">
              <text class="word-en">{{ row.word.word }}</text>
              <text v-if="row.ipaDisplay" class="word-ipa">{{ row.ipaDisplay }}</text>
              <text class="tag">{{ row.tagLabel }}</text>
            </view>
            <text class="word-zh">{{ row.word.meaning }}</text>
            <text v-if="row.word.mnemonic" class="word-tip">💡 {{ row.word.mnemonic }}</text>
          </view>
          <view class="word-actions" @tap.stop>
            <button
              type="button"
              class="act-btn"
              :class="{ starred: row.isStarred }"
              @tap="onToggleStar(row.word.id)"
            >
              {{ row.isStarred ? "★" : "☆" }}
            </button>
            <button
              v-if="row.pool === 1"
              type="button"
              class="act-btn text"
              @tap="onDemote(row.word.id)"
            >
              重学
            </button>
          </view>
        </view>
        <view v-if="filteredRows.length > displayLimit" class="more-row" @tap="displayLimit += 80">
          <text>加载更多（已显示 {{ visibleRows.length }} / {{ filteredRows.length }}）</text>
        </view>
      </scroll-view>
    </view>
  </DeviceShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onLoad, onShow, onUnload } from "@dcloudio/uni-app";
import DeviceShell from "@/components/DeviceShell.vue";
import NavHomeIconButton from "@/components/NavHomeIconButton.vue";
import { playWordReading, stop as stopAudio } from "@/adapters/audio";
import { getDeckMeta, loadDeck } from "@/adapters/deck/loadDeck";
import { COOLDOWN_MS } from "@/core/constants";
import {
  buildProgressIndex,
  getEffectivePoolFromIndex,
  getEffectiveValidHitsFromIndex,
  isPool2InCooldownFromIndex,
} from "@/core/progressIndex";
import { toggleStar } from "@/core/session";
import { applyProgressChange } from "@/core/storage";
import type { StorageRoot, WordItem } from "@/core/types";
import { setActiveGroup } from "@/state/activeGroup";
import { initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";
import { usePhoneticSystem } from "@/composables/usePhoneticSystem";

type StatusFilterKey = "all" | "pool3" | "pool2" | "cooldown" | "mastered";
type BrowseEntryFrom = "home" | "battle-report";

const words = ref<WordItem[]>([]);
const query = ref("");
const starredOnly = ref(false);
const statusFilter = ref<StatusFilterKey>("all");
const entryFrom = ref<BrowseEntryFrom>("home");

const displayLimit = ref(80);
const nowMs = ref(Date.now());

const root = computed(() => storageRoot.value);
const { phoneticSystem, ipaFor } = usePhoneticSystem();
const deckId = computed(() => root.value?.settings.deckId ?? "challenge_100");
const deckName = computed(() => getDeckMeta(deckId.value)?.name ?? "词库检索");

function ensureRoot(): StorageRoot {
  return storageRoot.value ?? initAppStorage();
}

function parseStatusTab(raw: string | undefined): StatusFilterKey | null {
  if (
    raw === "all" ||
    raw === "pool3" ||
    raw === "pool2" ||
    raw === "cooldown" ||
    raw === "mastered"
  ) {
    return raw;
  }
  return null;
}

onLoad((options) => {
  if (options?.from === "battle-report") {
    entryFrom.value = "battle-report";
    const tab = parseStatusTab(options.tab as string | undefined);
    statusFilter.value = tab ?? "mastered";
    starredOnly.value = false;
    query.value = "";
  } else {
    entryFrom.value = "home";
    // 首页「星标词汇」入口（SPEC v1.0.7 §3.1 / ARBITRATION 第 23 条）
    if (options?.starred === "1") {
      starredOnly.value = true;
    }
  }
});

const loadError = ref(false);

async function reloadBrowseDeck() {
  loadError.value = false;
  try {
    const r = ensureRoot();
    const pack = await loadDeck(r.settings.deckId);
    words.value = pack.words;
  } catch (err) {
    console.error("[browse] deck load failed", err);
    loadError.value = true;
  }
}

onShow(() => {
  nowMs.value = Date.now();
  void reloadBrowseDeck();
});

onUnload(() => {
  stopAudio();
});

watch([query, statusFilter, starredOnly], () => {
  displayLimit.value = 80;
});

function toggleStarredOnly() {
  starredOnly.value = !starredOnly.value;
}

interface BrowseRow {
  word: WordItem;
  ipaDisplay: string;
  pool: 1 | 2 | 3;
  validHits: 0 | 1 | 2;
  isStarred: boolean;
  inCooldown: boolean;
  cooldownMins: number;
  tagLabel: string;
  /** 排序用：最近写入 progress 的时间 */
  progressAt: number;
  deckIndex: number;
}

const allRows = computed<BrowseRow[]>(() => {
  const progress = root.value?.progress ?? [];
  const index = buildProgressIndex(progress);
  const now = nowMs.value;
  return words.value.map((w, deckIndex) => {
    const entry = index.get(w.id);
    const pool = getEffectivePoolFromIndex(index, w.id);
    const validHits = getEffectiveValidHitsFromIndex(index, w.id);
    const isStarred = Boolean(entry?.isStarred);
    const inCooldown =
      pool === 2 && isPool2InCooldownFromIndex(index, w.id, now, COOLDOWN_MS);
    const cooldownMins = inCooldown
      ? Math.max(1, Math.ceil((COOLDOWN_MS - (now - (entry?.lastValidHitAt ?? now))) / 60_000))
      : 0;
    let tagLabel = "0/2";
    if (pool === 1) {
      tagLabel = "已掌握";
    } else if (inCooldown) {
      tagLabel = `冷却 ${cooldownMins}m`;
    } else if (pool === 2) {
      tagLabel = `${validHits}/2`;
    }
    return {
      word: w,
      ipaDisplay: ipaFor(w),
      pool,
      validHits,
      isStarred,
      inCooldown,
      cooldownMins,
      tagLabel,
      progressAt: entry?.updatedAt ?? 0,
      deckIndex,
    };
  });
});

function sortBrowseRows(rows: BrowseRow[], filter: StatusFilterKey): BrowseRow[] {
  if (filter === "mastered" || filter === "pool2" || filter === "pool3") {
    return [...rows].sort((a, b) => {
      const dt = b.progressAt - a.progressAt;
      if (dt !== 0) return dt;
      return a.deckIndex - b.deckIndex;
    });
  }
  if (filter === "cooldown") {
    return [...rows].sort((a, b) => {
      const dt = b.cooldownMins - a.cooldownMins;
      if (dt !== 0) return dt;
      return a.deckIndex - b.deckIndex;
    });
  }
  return rows;
}

const starredCount = computed(
  () => allRows.value.filter((r) => r.isStarred).length
);

const statusTabs = computed(() => {
  const rows = allRows.value;
  return [
    { key: "all" as StatusFilterKey, label: "全部", count: rows.length },
    { key: "pool3" as StatusFilterKey, label: "陌生", count: rows.filter((r) => r.pool === 3).length },
    { key: "pool2" as StatusFilterKey, label: "待加强", count: rows.filter((r) => r.pool === 2).length },
    {
      key: "cooldown" as StatusFilterKey,
      label: "冷却中",
      count: rows.filter((r) => r.inCooldown).length,
    },
    {
      key: "mastered" as StatusFilterKey,
      label: "已掌握",
      count: rows.filter((r) => r.pool === 1).length,
    },
  ];
});

const filteredRows = computed(() => {
  const q = query.value.trim().toLowerCase();
  const status = statusFilter.value;
  const matched = allRows.value.filter((r) => {
    if (starredOnly.value && !r.isStarred) return false;
    if (status === "cooldown" && !r.inCooldown) return false;
    if (status === "pool3" && r.pool !== 3) return false;
    if (status === "pool2" && r.pool !== 2) return false;
    if (status === "mastered" && r.pool !== 1) return false;
    if (!q) return true;
    return (
      r.word.word.toLowerCase().includes(q) ||
      r.word.meaning.toLowerCase().includes(q)
    );
  });
  return sortBrowseRows(matched, status);
});

const visibleRows = computed(() => filteredRows.value.slice(0, displayLimit.value));

const canStartFilteredGroup = computed(() => {
  if (filteredRows.value.length === 0) return false;
  return (
    statusFilter.value !== "all" ||
    starredOnly.value ||
    query.value.trim().length > 0
  );
});

const batchInfoText = computed(() => {
  const count = filteredRows.value.length;
  const maxSize = root.value?.settings.groupSize ?? 10;
  const pick = Math.min(count, maxSize);
  const label = filterSummaryLabel();
  return count > maxSize
    ? `当前${label} ${count} 词 · 将取前 ${pick} 词`
    : `当前${label} ${count} 词`;
});

function filterSummaryLabel(): string {
  if (query.value.trim().length > 0) return "筛选结果";
  const statusMap: Record<StatusFilterKey, string> = {
    all: "",
    pool3: "陌生",
    pool2: "待加强",
    cooldown: "冷却词",
    mastered: "已掌握",
  };
  const statusPart = statusMap[statusFilter.value];
  if (starredOnly.value) {
    return statusPart ? `星标·${statusPart}` : "星标词";
  }
  return statusFilter.value === "all" ? "全部词" : statusPart;
}

function goBack() {
  stopAudio();
  if (entryFrom.value === "battle-report") {
    uni.navigateBack({
      fail: () => uni.redirectTo({ url: "/pages/summary/summary" }),
    });
    return;
  }
  uni.navigateBack({ fail: () => uni.reLaunch({ url: "/pages/index/index" }) });
}

function onPlay(word: WordItem) {
  stopAudio();
  void playWordReading(word, { accent: phoneticSystem.value }).catch(() => {});
}

function onToggleStar(wordId: string) {
  const r = ensureRoot();
  const next = toggleStar({ root: r, wordId, now: Date.now() });
  saveAppStorageRoot(next);
}

function onDemote(wordId: string) {
  const r = ensureRoot();
  const now = Date.now();
  const next = applyProgressChange(
    r,
    wordId,
    (prev) => ({
      wordId,
      pool: 2,
      validHits: 1,
      // 与答题内 Pool1→Pool2 降级一致：刷新冷却锚点，
      // 否则 1/2 + 纪元时间戳会让下一次快答绕过 30 分钟冷却直接回掌握
      lastValidHitAt: now,
      isStarred: Boolean(prev?.isStarred),
      isMasteredManual: false,
      reviewCount: prev?.reviewCount ?? 0,
      updatedAt: now,
      deviceId: r.deviceId,
    }),
    now
  );
  saveAppStorageRoot(next);
  uni.showToast({ title: "已移回待加强（1/2）", icon: "none" });
}

function startFilteredGroup() {
  const r = ensureRoot();
  const size = r.settings.groupSize;
  const ids = filteredRows.value.slice(0, size).map((x) => x.word.id);
  if (ids.length === 0) return;
  setActiveGroup({
    deckId: r.settings.deckId,
    mode: "all",
    wordIds: ids,
    practiceScope: {
      kind: "browse-filter",
      starredOnly: starredOnly.value,
      query: query.value.trim(),
      statusFilter: statusFilter.value,
      orderedCandidateIds: filteredRows.value.map((x) => x.word.id),
      consumedIds: [],
    },
  });
  uni.navigateTo({ url: "/pages/list/list" });
}
</script>

<style scoped>
.screen-browse {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg);
  color: var(--ink);
}

.topbar {
  height: 46px;
  padding: 0 14px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.nav-back {
  border: none;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  padding: 0;
  margin: 0;
  line-height: 1.2;
}

.topbar-title {
  font-size: 14px;
  font-weight: 700;
}

.topbar-count {
  font-size: 12px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}

.filter-panel {
  padding: 10px 14px 10px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.search-star-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.search-field-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--bg);
  box-sizing: border-box;
}

.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: none;
  background: transparent;
  /* ≥16px 避免 iOS 聚焦自动放大 */
  font-size: 16px;
  color: var(--ink);
}

.search-clear {
  border: none;
  background: transparent;
  font-size: 12px;
  color: var(--ink-2);
  padding: 4px 2px;
  margin: 0;
  flex-shrink: 0;
  line-height: 1;
}

.search-clear::after {
  border: none;
}

.star-filter-btn {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  height: 36px;
  margin: 0;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--ink-2);
}

.star-filter-btn::after {
  border: none;
}

.star-filter-btn.active {
  background: var(--accent);
  color: var(--accent-contrast);
  border-color: var(--accent);
}

.star-filter-btn.active .chip-label,
.star-filter-btn.active .chip-count {
  color: var(--accent-contrast);
}

.chip-row {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: stretch;
  gap: 5px;
  width: 100%;
  box-sizing: border-box;
}

.chip {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 4px;
  border: 1px solid var(--line);
  border-radius: 10px;
  color: var(--ink-2);
  background: var(--surface);
}

.chip.active {
  background: var(--accent);
  color: var(--accent-contrast);
  border-color: var(--accent);
}

.chip-label,
.chip-count {
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

.chip-count {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
}

.chip-sep {
  width: 1px;
  height: 11px;
  margin: 0 3px;
  background: currentColor;
  opacity: 0.25;
  flex-shrink: 0;
}

.chip.active .chip-label,
.chip.active .chip-count {
  color: var(--accent-contrast);
}

.batch-bar {
  padding: 8px 14px;
  border-bottom: 1px solid var(--line);
  background: var(--surface-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.batch-info {
  font-size: 12px;
  color: var(--ink-2);
}

.batch-btn {
  border: none;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 12px;
  border-radius: var(--radius-sm);
  margin: 0;
  line-height: 1.3;
}

.list-scroll {
  flex: 1;
  min-height: 0;
}

.empty-state {
  padding: 48px 16px;
  text-align: center;
  color: var(--ink-2);
  font-size: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.retry-btn {
  margin: 0;
  padding: 7px 22px;
  height: 36px;
  line-height: 22px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 13px;
  font-weight: 700;
}

.retry-btn::after {
  border: none;
}

.word-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--line-soft);
  background: var(--surface);
}

.word-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.word-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
}

.word-en {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.word-ipa {
  font-size: 11px;
  color: var(--ink-3);
}

.tag {
  font-size: 10px;
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: 4px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}

.word-zh {
  font-size: 13px;
  color: var(--ink);
}

.word-tip {
  font-size: 11px;
  color: var(--ink-2);
}

.word-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.act-btn {
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--ink-2);
  font-size: 14px;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  margin: 0;
  line-height: 1.2;
}

.act-btn.starred {
  color: var(--ink);
  border-color: var(--ink);
}

.act-btn.text {
  font-size: 11px;
}

.more-row {
  padding: 14px;
  text-align: center;
  font-size: 12px;
  color: var(--ink-2);
  background: var(--bg);
}
</style>

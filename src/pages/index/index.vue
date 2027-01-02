<template>
  <DeviceShell>
    <view class="screen-home">
      <view class="topbar">
        <view class="deck-select" @tap="deckPickerOpen = true">
          <text class="deck-select-text">{{ currentDeckName }}</text>
          <text class="deck-select-caret">▾</text>
        </view>
        <view class="topbar-right">
          <button
            type="button"
            class="pill-tag"
            :class="{ passed: phoneticsPassed }"
            @tap="onPhoneticsTap"
          >
            {{ phoneticsPassed ? "音标已通关" : "音标课堂" }}
          </button>
          <SettingsGearButton @tap="settingsOpen = true" />
        </view>
      </view>

      <view class="ms-hero">
        <view class="ms-caption">
          <text>已掌握词汇量</text>
          <text class="ms-caption-sub">{{ captionSubText }}</text>
        </view>
        <view class="ms-counter">
          <text class="num">{{ masteredTotal }}</text>
          <text class="denom">/ {{ milestoneGoalValue }} 词</text>
        </view>
        <view class="ruler-track">
          <view class="ruler-fill" :style="{ width: barWidth + '%' }" />
        </view>
        <view class="ruler-ticks">
          <text
            v-for="tick in ticks"
            :key="tick"
            :class="{ active: masteredTotal >= tick }"
          >
            {{ tick }}
          </text>
        </view>
        <view v-if="bannerText" class="ms-banner show">{{ bannerText }}</view>
        <view class="hero-divider" />
        <view class="hero-foot" @tap="onOpenBrowse">
          <text class="hero-foot-text" decode="true">
            全部词库清单 ({{ deckWordTotal }})&nbsp;·&nbsp;★&nbsp;{{
              starredCount
            }}&nbsp;·&nbsp;↻&nbsp;{{ cooldownCount }} 冷却中
          </text>
          <text class="hero-foot-arrow">→</text>
        </view>
      </view>

      <view class="pool-section">
        <view class="section-title">
          三词池调度 · 候补
          <text class="strong">{{ reserveCount }}</text>
          词
        </view>
        <view v-if="cooldownHint" class="pool-hint">{{ cooldownHint }}</view>
        <view class="pool-grid">
          <view
            v-for="chip in poolChips"
            :key="chip.mode"
            class="pool-chip"
            :class="{ selected: scheduleMode === chip.mode }"
            @tap="scheduleMode = chip.mode"
          >
            <text class="pool-chip-label">{{ chip.label }}</text>
            <text class="pool-chip-count">{{ chip.count }}</text>
          </view>
        </view>
      </view>

      <view class="size-section">
        <view class="section-title">每组词量</view>
        <view class="size-pills">
          <button
            type="button"
            class="size-pill"
            :class="{ active: groupSize === 10 }"
            @tap="setGroupSize(10)"
          >
            10 词
          </button>
          <button
            type="button"
            class="size-pill"
            :class="{ active: groupSize === 20 }"
            @tap="setGroupSize(20)"
          >
            20 词 (推荐)
          </button>
          <button
            type="button"
            class="size-pill"
            :class="{ active: groupSize === 30 }"
            @tap="setGroupSize(30)"
          >
            30 词
          </button>
          <button
            type="button"
            class="size-pill"
            :class="{ active: isCustomSize }"
            @tap="onCustomSize"
          >
            自定义 {{ customDisplay }} 词 ▾
          </button>
        </view>
        <view class="size-note">支持 5 ~ 100 词自定义，可随能力提升调节</view>
      </view>

      <view class="cta-dock">
        <button type="button" class="btn-cta" @tap="onStartGroup">
          开始本组 {{ startWordCount }} 词 →
        </button>
      </view>

      <DeckPickerSheet
        :open="deckPickerOpen"
        :current-deck-id="currentDeckId"
        :progress="root?.progress ?? []"
        @close="deckPickerOpen = false"
        @select="onDeckSelect"
      />

      <SettingsDrawer
        :open="settingsOpen"
        @close="settingsOpen = false"
        @storage-replaced="onStorageReplaced"
      />
    </view>
  </DeviceShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onShow } from "@dcloudio/uni-app";
import DeviceShell from "@/components/DeviceShell.vue";
import SettingsGearButton from "@/components/SettingsGearButton.vue";
import SettingsDrawer from "@/components/SettingsDrawer.vue";
import DeckPickerSheet from "@/components/DeckPickerSheet.vue";
import { isDeckAvailable, listDecks, loadDeck } from "@/adapters/deck/loadDeck";
import { scheduleGroup } from "@/core";
import { updateSettings } from "@/core/settings";
import type { ScheduleMode, StorageRoot, WordItem } from "@/core/types";
import { clearActiveGroup, getActiveGroup, setActiveGroup } from "@/state/activeGroup";
import { initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";
import { findCrossDeckMatches, syncCrossDeckProgress } from "@/utils/crossDeckSync";
import {
  countMasteredInDeck,
  milestoneBannerText,
  milestoneBarPercent,
  milestoneGoal,
  milestoneTicks,
} from "@/utils/deckMastered";

const deckCatalog = listDecks();
const deckNameById: Record<string, string> = Object.fromEntries(
  deckCatalog.map((d) => [d.id, d.name])
);

const settingsOpen = ref(false);
const deckPickerOpen = ref(false);
const scheduleMode = ref<ScheduleMode>("all");
const deckWords = ref<WordItem[]>([]);
const deckWordIdSet = ref<ReadonlySet<string>>(new Set());
const customSize = ref(35);

const root = computed(() => storageRoot.value);
const groupSize = computed(() => root.value?.settings.groupSize ?? 20);
const phoneticsPassed = computed(() => root.value?.settings.phoneticsPassed ?? false);

const currentDeckId = computed(
  () => root.value?.settings.deckId ?? "challenge_100"
);

const currentDeckName = computed(
  () => deckNameById[currentDeckId.value] ?? "选择词库"
);

const captionSubText = computed(() => {
  const id = currentDeckId.value;
  if (id === "challenge_100") return "首包离线音频已就绪";
  if (id === "cet4_core") return "四级高频核心 · 进度跨包共享";
  if (id === "cet4_full") return "四级考纲全量 · 进度跨包共享";
  if (id === "cet6_inc") return "六级纯增量 · 已剔除四级词";
  return "四级 + 六级完整词库";
});

function ensureRoot(): StorageRoot {
  return storageRoot.value ?? initAppStorage();
}

async function reloadDeck(deckId: string) {
  try {
    const pack = await loadDeck(deckId);
    deckWords.value = pack.words;
    deckWordIdSet.value = new Set(pack.words.map((w) => w.id));
  } catch (err) {
    console.error("[deck] failed to load", deckId, err);
    uni.showToast({ title: "词库加载失败", icon: "none" });
  }
}

onShow(async () => {
  const r = ensureRoot();
  await reloadDeck(r.settings.deckId);
});

watch(
  () => root.value?.settings.deckId,
  async (deckId) => {
    if (!deckId || !isDeckAvailable(deckId)) {
      return;
    }
    await reloadDeck(deckId);
  }
);

const masteredTotal = computed(() => {
  if (!root.value) {
    return 0;
  }
  return countMasteredInDeck(root.value.progress, deckWordIdSet.value);
});

const milestoneGoalValue = computed(() => milestoneGoal(masteredTotal.value));
const ticks = computed(() => milestoneTicks(masteredTotal.value));
const barWidth = computed(() =>
  milestoneBarPercent(masteredTotal.value, milestoneGoalValue.value)
);
const bannerText = computed(() => milestoneBannerText(masteredTotal.value));

const deckWordTotal = computed(() => deckWords.value.length);

const starredCount = computed(() => {
  if (!root.value) {
    return 0;
  }
  return root.value.progress.filter(
    (p) => p.isStarred && deckWordIdSet.value.has(p.wordId)
  ).length;
});

const schedulePreview = computed(() => {
  if (!root.value || deckWords.value.length === 0) {
    return null;
  }
  const now = Date.now();
  return scheduleGroup({
    words: deckWords.value,
    progress: root.value.progress,
    mode: scheduleMode.value,
    groupSize: groupSize.value,
    now,
  });
});

const scheduleClassify = computed(() => {
  if (!root.value || deckWords.value.length === 0) {
    return null;
  }
  return scheduleGroup({
    words: deckWords.value,
    progress: root.value.progress,
    mode: "all",
    groupSize: groupSize.value,
    now: Date.now(),
  });
});

const reserveCount = computed(() => {
  const total = deckWords.value.length;
  const active = getActiveGroup();
  if (active?.wordIds.length) {
    return Math.max(0, total - active.wordIds.length);
  }
  const rc = scheduleClassify.value?.readyCounts;
  if (!rc) {
    return total;
  }
  return rc.pool1 + rc.pool2 + rc.pool3;
});

const cooldownCount = computed(
  () => scheduleClassify.value?.readyCounts.pool2Cooldown ?? 0
);

const startWordCount = computed(() => schedulePreview.value?.wordIds.length ?? 0);

const cooldownHint = computed(() => {
  if (scheduleMode.value !== "pool2") {
    return "";
  }
  return schedulePreview.value?.warning ?? "";
});

const poolChips = computed(() => {
  const rc = scheduleClassify.value?.readyCounts;
  const allPreview = scheduleClassify.value?.wordIds.length ?? 0;
  return [
    { mode: "all" as ScheduleMode, label: "推荐配比", count: allPreview },
    { mode: "pool2" as ScheduleMode, label: "待加强 (1/2)", count: rc?.pool2 ?? 0 },
    { mode: "pool3" as ScheduleMode, label: "陌生 (0/2)", count: rc?.pool3 ?? 0 },
    { mode: "pool1" as ScheduleMode, label: "保级抽检", count: rc?.pool1 ?? 0 },
  ];
});

const isCustomSize = computed(() => ![10, 20, 30].includes(groupSize.value));

const customDisplay = computed(() =>
  isCustomSize.value ? groupSize.value : customSize.value
);

function persist(next: StorageRoot) {
  saveAppStorageRoot(next);
}

function onOpenBrowse() {
  uni.navigateTo({ url: "/pages/browse/browse" });
}

async function maybePromptCrossDeckSync(newDeckId: string, prevDeckId: string) {
  if (!prevDeckId || prevDeckId === newDeckId) return;
  const r = ensureRoot();
  if (r.progress.length === 0) return;
  try {
    const [srcPack, targetPack] = await Promise.all([
      loadDeck(prevDeckId),
      loadDeck(newDeckId),
    ]);
    const summary = findCrossDeckMatches({
      progress: r.progress,
      sourceWords: srcPack.words,
      targetWords: targetPack.words,
    });
    if (summary.syncableCount <= 0) return;
    uni.showModal({
      title: "检测到重合词汇",
      content: `与上一词书有 ${summary.syncableCount} 个已学词可同步到当前词书，是否立即同步？`,
      confirmText: "一键同步",
      cancelText: "暂不",
      success: (res) => {
        if (!res.confirm) return;
        const latest = ensureRoot();
        const synced = syncCrossDeckProgress({
          root: latest,
          sourceWords: srcPack.words,
          targetWords: targetPack.words,
          now: Date.now(),
        });
        if (synced.syncedCount > 0) {
          persist(synced.root);
          uni.showToast({
            title: `已同步 ${synced.syncedCount} 个词汇`,
            icon: "none",
          });
        }
      },
    });
  } catch {
    /* ignore background hint failure */
  }
}

function onDeckSelect(deckId: string) {
  if (!isDeckAvailable(deckId)) {
    uni.showToast({ title: "即将推出", icon: "none" });
    return;
  }
  const current = ensureRoot();
  const prevDeckId = current.settings.deckId;
  const now = Date.now();
  const next = updateSettings(current, { deckId }, now);
  try {
    persist(next);
  } catch (err) {
    console.error("[deck] failed to switch", deckId, err);
    uni.showToast({ title: "词书切换失败", icon: "none" });
    return;
  }
  if (prevDeckId !== deckId) {
    const active = getActiveGroup();
    if (active && active.deckId !== deckId) {
      clearActiveGroup();
    }
    void maybePromptCrossDeckSync(deckId, prevDeckId);
  }
}

function setGroupSize(size: number) {
  if (groupSize.value === size) {
    return;
  }
  const now = Date.now();
  const next = updateSettings(ensureRoot(), { groupSize: size }, now);
  persist(next);
}

function onCustomSize() {
  uni.showModal({
    title: "自定义每组词量",
    editable: true,
    placeholderText: "输入 5 ~ 100 的整数",
    confirmText: "确定",
    cancelText: "取消",
    success: (res) => {
      if (!res.confirm) return;
      const parsed = Number.parseInt(String(res.content ?? "").trim(), 10);
      if (!Number.isInteger(parsed) || parsed < 5 || parsed > 100) {
        uni.showToast({ title: "请输入 5 ~ 100 的整数", icon: "none" });
        return;
      }
      customSize.value = parsed;
      setGroupSize(parsed);
    },
  });
}

function onPhoneticsTap() {
  uni.navigateTo({ url: "/pages/phonetics/phonetics" });
}

async function onStorageReplaced() {
  const r = ensureRoot();
  await reloadDeck(r.settings.deckId);
}

function onStartGroup() {
  const preview = schedulePreview.value;
  if (!preview || preview.wordIds.length === 0) {
    uni.showToast({ title: "暂无可用词", icon: "none" });
    return;
  }
  const r = ensureRoot();
  setActiveGroup({
    deckId: r.settings.deckId,
    mode: scheduleMode.value,
    wordIds: preview.wordIds,
  });
  uni.navigateTo({ url: "/pages/list/list" });
}

initAppStorage();
if (isDeckAvailable(ensureRoot().settings.deckId)) {
  loadDeck(ensureRoot().settings.deckId).then((pack) => {
    deckWords.value = pack.words;
    deckWordIdSet.value = new Set(pack.words.map((w) => w.id));
  });
}
</script>

<style scoped>
.screen-home {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg);
}

.topbar {
  padding: 10px 16px 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
  font-size: 13px;
  background: var(--bg);
  z-index: 5;
}

.deck-select {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
  padding: 8px 13px;
  max-width: 200px;
  overflow: hidden;
  white-space: nowrap;
}

.deck-select-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.deck-select-caret {
  font-size: 10px;
  color: var(--ink-2);
  flex-shrink: 0;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 9px;
  flex-shrink: 0;
}

.pill-tag {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  padding: 7px 13px;
  line-height: 1.2;
}

.pill-tag.passed {
  border-color: transparent;
  background: var(--surface-muted);
  color: var(--ink);
}

.ms-hero {
  flex: 0 1 auto;
  margin: 12px 16px 0;
  padding: 17px 18px 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
}

.ms-caption {
  font-size: 13px;
  color: var(--ink);
  font-weight: 500;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.ms-caption-sub {
  font-size: 12px;
  color: var(--ink-3);
}

.ms-counter {
  margin: 10px 0 16px;
  display: flex;
  align-items: baseline;
  gap: 7px;
  font-variant-numeric: tabular-nums;
}

.ms-counter .num {
  font-size: 62px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -1.5px;
  color: var(--ink);
}

.ms-counter .denom {
  font-size: 16px;
  color: var(--ink-2);
  font-weight: 600;
}

.ruler-track {
  width: 100%;
  height: 9px;
  background: var(--surface-muted);
  border-radius: 999px;
  overflow: hidden;
}

.ruler-fill {
  height: 100%;
  background: var(--ink);
  border-radius: 999px;
  transition: width 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}

.ruler-ticks {
  margin-top: 8px;
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}

.ruler-ticks .active {
  color: var(--ink);
  font-weight: 700;
}

.ms-banner {
  margin-top: 12px;
  padding: 7px 11px;
  background: var(--ink);
  color: #ffffff;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 700;
  display: none;
}

.ms-banner.show {
  display: block;
}

.hero-divider {
  margin-top: 14px;
  height: 1px;
  background: var(--line-soft);
}

.hero-foot {
  padding-top: 13px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.hero-foot-text {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hero-foot-arrow {
  font-size: 15px;
  color: var(--ink-2);
  flex-shrink: 0;
}

.pool-section {
  flex: 1;
  min-height: 0;
  padding: 14px 16px 4px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
}

.section-title {
  font-size: 14px;
  color: var(--ink-2);
  font-weight: 500;
}

.section-title .strong {
  color: var(--ink);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.pool-hint {
  font-size: 11px;
  color: var(--ink-2);
  line-height: 1.4;
}

.pool-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.pool-chip {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  border-radius: 14px;
  padding: 15px 15px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-variant-numeric: tabular-nums;
}

.pool-chip-label {
  font-size: 14px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pool-chip-count {
  font-size: 16px;
  font-weight: 800;
  flex-shrink: 0;
}

.pool-chip.selected {
  border-color: var(--ink);
  background: var(--ink);
  color: #ffffff;
}

.size-section {
  padding: 10px 16px 12px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  flex-shrink: 0;
}

.size-pills {
  display: flex;
  gap: 8px;
}

.size-pill {
  flex: 1 1 0;
  min-width: 0;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  padding: 9px 4px;
  line-height: 1.2;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.size-pill.active {
  border-color: var(--ink);
  background: var(--ink);
  color: #ffffff;
}

.size-note {
  font-size: 12px;
  color: var(--ink-3);
  line-height: 1.4;
}

.cta-dock {
  padding: 8px 16px calc(18px + env(safe-area-inset-bottom));
  flex-shrink: 0;
}

.btn-cta {
  width: 100%;
  height: 58px;
  background: var(--ink);
  color: #ffffff;
  border: none;
  border-radius: 18px;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.4px;
}

.btn-cta:active {
  opacity: 0.85;
}
</style>

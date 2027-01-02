<template>
  <DeviceShell>
    <view class="screen-home">
      <view v-show="activeTab === 'learn'" class="tab-body tab-body--learn">
      <view class="topbar">
        <view class="topbar-left">
          <view class="brand-mark" aria-label="QSwift 极简背词 BETA 版">
            <text class="brand-mark-q">Q</text>
            <text class="brand-beta-tag">{{ channelLabel }}</text>
          </view>
          <view class="deck-select" @tap="deckPickerOpen = true">
            <text class="deck-select-text">{{ currentDeckName }}</text>
            <text class="deck-select-caret">▾</text>
          </view>
        </view>
        <view class="topbar-right">
          <button
            type="button"
            class="pill-tag"
            :class="{ passed: phoneticsPassed }"
            @tap="onPhoneticsTap"
          >
            {{ phoneticsPillLabel }}
          </button>
          <SettingsGearButton @tap="settingsOpen = true" />
        </view>
      </view>

      <view class="ms-hero">
        <view class="ms-caption">
          <text>已掌握词汇量</text>
          <text class="ms-caption-sub">{{ masteryPercentText }}</text>
        </view>
        <view class="ms-counter">
          <text class="num">{{ masteredTotal }}</text>
          <text class="denom">/ {{ deckTotalCount }} 词</text>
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
        <view
          v-if="historyAvailable"
          class="streak-line streak-line--link"
          @tap="onOpenHistory"
        >
          <text>{{ streakLine || "学习记录" }}</text>
          <text class="streak-line-arrow">›</text>
        </view>
        <view v-if="manualMastered > 0" class="caliber-line">
          验收掌握 {{ verifiedMastered }} · 扫读标记 {{ manualMastered }}
        </view>
        <view class="hero-divider" />
        <view class="entry-cols">
          <view class="entry-col" @tap="onOpenBrowse('all')">
            <view class="entry-row">
              <text class="entry-title">全部词库 {{ deckTotalCount }}</text>
              <text class="entry-arrow">›</text>
            </view>
            <text class="entry-sub">冷却 {{ cooldownCount }}<text v-if="longReviewEnabled && longReviewDueCount > 0"> · 待复习 {{ longReviewDueCount }}</text></text>
          </view>
          <view class="entry-col-divider" />
          <view
            class="entry-col"
            :class="{ 'entry-col--muted': starredCount === 0 }"
            @tap="onOpenBrowse('starred')"
          >
            <view class="entry-row">
              <text class="entry-title">★ 星标 {{ starredCount }}</text>
              <text class="entry-arrow">›</text>
            </view>
            <text class="entry-sub">专练与筛选</text>
          </view>
        </view>
      </view>

      <HomeDebtCta
        :today-count="debtSummary.todayCount"
        :deferred-count="debtSummary.deferredCount"
        :resume-debt="Boolean(resumeDebtQuiz)"
        :resume-remaining="resumeDebtQuiz?.remaining"
        :disabled="deckLoadError"
        @start="onDebtStart"
      />

      <view class="cta-dock">
        <view v-if="deckLoadError" class="deck-error-bar">
          <text class="deck-error-text">词库加载失败，请重试</text>
          <button type="button" class="deck-error-retry" @tap="retryLoadDeck">重试</button>
        </view>
        <text v-if="checkpointWarn" class="plan-warn">{{ checkpointWarn }}</text>
        <button
          type="button"
          class="btn-cta"
          :disabled="primaryCtaDisabled"
          @tap="onPrimaryTap"
        >
          {{ primaryCtaLabel }} →
        </button>
      </view>
      </view>

      <view v-if="activeTab === 'rank'" class="tab-body">
        <RankView
          :progress="root?.progress ?? []"
          :current-deck-id="currentDeckId"
          :spot-check-due-count="spotCheckDueCount"
          @select-deck="onDeckSelectFromRank"
          @go-spot-check="onGoSpotCheck"
        />
      </view>

      <BottomTabBar :model-value="activeTab" @change="onTabChange" />

      <DeckPickerSheet
        :open="deckPickerOpen"
        :current-deck-id="currentDeckId"
        :progress="root?.progress ?? []"
        @close="deckPickerOpen = false"
        @select="onDeckSelect"
        @open-import="onOpenTextImport"
      />

      <TextImportSheet
        :open="textImportOpen"
        :progress="root?.progress ?? []"
        @close="textImportOpen = false"
        @created="onCustomDeckCreated"
      />

      <SettingsDrawer
        :open="settingsOpen"
        @close="settingsOpen = false"
        @storage-replaced="onStorageReplaced"
      />

      <ConfigSheet
        :open="configSheetOpen"
        :schedule-mode="scheduleMode"
        :group-size="groupSize"
        :pool-cards="poolCards"
        :sub-line="configSubLine"
        :cooldown-hint="cooldownHint"
        :planned-count="plannedCount"
        :is-custom-size="isCustomSize"
        :custom-display="customDisplay"
        @close="configSheetOpen = false"
        @select-mode="scheduleMode = $event"
        @select-size="setGroupSize"
        @custom-size="onCustomSize"
        @confirm="onSheetConfirm"
      />
    </view>
  </DeviceShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onBackPress, onHide, onShow } from "@dcloudio/uni-app";
import DeviceShell from "@/components/DeviceShell.vue";
import SettingsGearButton from "@/components/SettingsGearButton.vue";
import SettingsDrawer from "@/components/SettingsDrawer.vue";
import DeckPickerSheet from "@/components/DeckPickerSheet.vue";
import TextImportSheet from "@/components/TextImportSheet.vue";
import BottomTabBar from "@/components/BottomTabBar.vue";
import ConfigSheet from "@/components/ConfigSheet.vue";
import HomeDebtCta from "@/components/home/HomeDebtCta.vue";
import RankView from "@/components/rank/RankView.vue";
import { useHomeDebtEntry } from "@/composables/useHomeDebtEntry";
import { startDebtQuizFlow } from "@/composables/useQuizSession";
import { isDeckAvailable, listDecks, loadDeck } from "@/adapters/deck/loadDeck";
import { enrollLongReviewForWordIds, scheduleGroup } from "@/core";
import {
  loadStudySessions,
  studyStreakDaysFrom,
  todayLearnedCountFrom,
} from "@/core/studySessionLog";
import type { VocabStudySession } from "@/core/studySessionTypes";
import { isLongReviewDueOrVirtual, isLongReviewEnabled } from "@/core/longReview";
import { updateSettings } from "@/core/settings";
import type { ScheduleMode, StorageRoot, WordItem } from "@/core/types";
import { clearActiveGroup, getActiveGroup, getRotateExcludeWordIds, setActiveGroup } from "@/state/activeGroup";
import {
  getStorageIO,
  initAppStorage,
  saveAppStorageRoot,
  storageRoot,
} from "@/state/appStorage";
import { findCrossDeckMatches, syncCrossDeckProgress } from "@/utils/crossDeckSync";
import { APP_CHANNEL_LABEL } from "@/core/constants";
import {
  countManualMasteredInDeck,
  countMasteredInDeck,
  countVerifiedMasteredInDeck,
  deckProgressPercent,
  deckProgressTicks,
  milestoneBannerText,
} from "@/utils/deckMastered";
import {
  buildHomeLearningPlan,
  formatHomeBreakdownLine,
} from "@/utils/homeLearningPlan";
import {
  readValidCheckpoint,
  restoreGroupCheckpoint,
} from "@/utils/groupCheckpointSync";

const deckCatalog = computed(() => listDecks(getStorageIO()));

type HomeTabId = "learn" | "rank";

const activeTab = ref<HomeTabId>("learn");
const channelLabel = APP_CHANNEL_LABEL;
const settingsOpen = ref(false);
const deckPickerOpen = ref(false);
const textImportOpen = ref(false);
const configSheetOpen = ref(false);
const checkpointWarn = ref("");
const scheduleMode = ref<ScheduleMode>("all");
const deckWords = ref<WordItem[]>([]);
const deckWordIdSet = ref<ReadonlySet<string>>(new Set());
const customSize = ref(35);
const scheduleNowMs = ref(Date.now());
let scheduleClockTimer: ReturnType<typeof setInterval> | null = null;

function tickScheduleClock() {
  scheduleNowMs.value = Date.now();
}

function startScheduleClock() {
  if (scheduleClockTimer) {
    clearInterval(scheduleClockTimer);
  }
  scheduleClockTimer = setInterval(tickScheduleClock, 60_000);
}

function stopScheduleClock() {
  if (scheduleClockTimer) {
    clearInterval(scheduleClockTimer);
    scheduleClockTimer = null;
  }
}

const root = computed(() => storageRoot.value);
const groupSize = computed(() => root.value?.settings.groupSize ?? 20);
const phoneticsPassed = computed(() => root.value?.settings.phoneticsPassed ?? false);
const phoneticsStudiedAck = computed(
  () => root.value?.settings.phoneticsStudiedAck === true
);
const phoneticsPillLabel = computed(() => {
  if (phoneticsPassed.value) {
    return "音标已通关";
  }
  if (phoneticsStudiedAck.value) {
    return "学过音标";
  }
  return "音标课堂";
});

const currentDeckId = computed(
  () => root.value?.settings.deckId ?? "challenge_100"
);

const currentDeck = computed(
  () =>
    deckCatalog.value.find((deck) => deck.id === currentDeckId.value) ??
    deckCatalog.value[0]
);

const currentDeckName = computed(() => currentDeck.value?.name ?? "选择词库");

function ensureRoot(): StorageRoot {
  return storageRoot.value ?? initAppStorage();
}

const deckLoadError = ref(false);

async function reloadDeck(deckId: string) {
  deckLoadError.value = false;
  try {
    const pack = await loadDeck(deckId);
    deckWords.value = pack.words;
    deckWordIdSet.value = new Set(pack.words.map((w) => w.id));
  } catch (err) {
    console.error("[deck] failed to load", deckId, err);
    deckLoadError.value = true;
    uni.showToast({ title: "词库加载失败，可点击重试", icon: "none" });
  }
}

function retryLoadDeck() {
  void reloadDeck(currentDeckId.value);
}

onShow(async () => {
  tickScheduleClock();
  startScheduleClock();
  const r = ensureRoot();
  studySessionList.value = loadStudySessions(getStorageIO());
  await reloadDeck(r.settings.deckId);
});

onHide(() => {
  stopScheduleClock();
});

// 系统返回键优先关闭首页弹层（设置/选词/调整面板），避免直接退出 App
onBackPress(() => {
  if (settingsOpen.value) {
    settingsOpen.value = false;
    return true;
  }
  if (textImportOpen.value) {
    textImportOpen.value = false;
    return true;
  }
  if (deckPickerOpen.value) {
    deckPickerOpen.value = false;
    return true;
  }
  if (configSheetOpen.value) {
    configSheetOpen.value = false;
    return true;
  }
  return false;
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

/** 验收掌握（里程碑信用口径，不含左滑手动标记） */
const verifiedMastered = computed(() => {
  if (!root.value) {
    return 0;
  }
  return countVerifiedMasteredInDeck(root.value.progress, deckWordIdSet.value);
});

/** 扫读手动标记、尚未验收的词数 */
const manualMastered = computed(() => {
  if (!root.value) {
    return 0;
  }
  return countManualMasteredInDeck(root.value.progress, deckWordIdSet.value);
});

const deckTotalCount = computed(() => {
  const total = currentDeck.value?.totalCount ?? 0;
  return total > 0 ? total : deckWords.value.length;
});
const ticks = computed(() => deckProgressTicks(deckTotalCount.value));
const barWidth = computed(() =>
  deckProgressPercent(masteredTotal.value, deckTotalCount.value)
);
// 里程碑只按"验收掌握"点亮，避免左滑批量标记造成节点虚高重复庆祝
const bannerText = computed(() => milestoneBannerText(verifiedMastered.value));

/** 主卡右上角：掌握率小字（工程状态文案已移至 ⚙ 设置·关于，SPEC v1.0.7 §3.1） */
const masteryPercentText = computed(() => `掌握率 ${barWidth.value}%`);

/** 学习流水（onShow 刷新一次，供今日词数 / 连续天数 / 学习记录入口共用） */
const studySessionList = ref<VocabStudySession[]>([]);

/** 有历史战报流水时才展示「学习记录」入口 */
const historyAvailable = computed(() => studySessionList.value.length > 0);

/** 轻量学习反馈：今日已学 N 词 · 连续 M 天（纯文字，不制造焦虑） */
const streakLine = computed(() => {
  const now = Date.now();
  const list = studySessionList.value;
  const todayCount = todayLearnedCountFrom(list, now);
  const streak = studyStreakDaysFrom(list, now);
  const parts: string[] = [];
  if (todayCount > 0) {
    parts.push(`今日已学 ${todayCount} 词`);
  }
  if (streak > 0) {
    parts.push(`连续 ${streak} 天`);
  }
  return parts.join(" · ");
});

function onOpenHistory() {
  uni.navigateTo({ url: "/pages/history/history" });
}

/** 长期复习：开关状态与今日到期数量 */
const longReviewEnabled = computed(
  () => isLongReviewEnabled(root.value?.settings ?? {})
);

const longReviewDueCount = computed(() => {
  if (!root.value || !longReviewEnabled.value) {
    return 0;
  }
  const now = Date.now();
  return root.value.progress.filter(
    (p) => p.pool === 1 && isLongReviewDueOrVirtual(p, now)
  ).length;
});

const starredCount = computed(() => {
  if (!root.value) {
    return 0;
  }
  return root.value.progress.filter(
    (p) => p.isStarred && deckWordIdSet.value.has(p.wordId)
  ).length;
});

/** 推荐配比（mode=all）的调度结果：chip 计数与本组构成都以它为准 */
const scheduleAll = computed(() => {
  if (!root.value || deckWords.value.length === 0) {
    return null;
  }
  return scheduleGroup({
    words: deckWords.value,
    progress: root.value.progress,
    mode: "all",
    groupSize: groupSize.value,
    now: scheduleNowMs.value,
    rotateExcludeWordIds: getRotateExcludeWordIds(),
    longReviewExperiment: isLongReviewEnabled(root.value.settings),
  });
});

/** 当前选中模式的调度结果；默认 all 直接复用 scheduleAll，避免重复计算 */
const schedulePreview = computed(() => {
  if (scheduleMode.value === "all") {
    return scheduleAll.value;
  }
  if (!root.value || deckWords.value.length === 0) {
    return null;
  }
  return scheduleGroup({
    words: deckWords.value,
    progress: root.value.progress,
    mode: scheduleMode.value,
    groupSize: groupSize.value,
    now: scheduleNowMs.value,
    rotateExcludeWordIds: getRotateExcludeWordIds(),
    longReviewExperiment: isLongReviewEnabled(root.value.settings),
  });
});

/** readyCounts 是全量词库分桶计数，与 mode/groupSize/rotate 无关，直接复用 scheduleAll 的结果 */
const scheduleClassify = computed(() => scheduleAll.value);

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

const spotCheckDueCount = computed(
  () => scheduleClassify.value?.readyCounts.pool1 ?? 0
);

const validCheckpoint = computed(() => {
  const r = root.value;
  if (!r || deckWords.value.length === 0) {
    return null;
  }
  return readValidCheckpoint({
    io: getStorageIO(),
    root: r,
    words: deckWords.value,
  });
});

const { debtSummary, resumeDebtQuiz } = useHomeDebtEntry({
  root,
  words: deckWords,
  nowMs: scheduleNowMs,
  checkpoint: validCheckpoint,
});

const homePlan = computed(() => {
  const r = root.value;
  if (!r || deckWords.value.length === 0) {
    return {
      primaryLabel: "加载词库中…",
      primaryMode: "empty" as const,
      breakdown: { reviewReady: 0, newWords: 0, spotCheck: 0 },
      plannedCount: 0,
    };
  }
  return buildHomeLearningPlan({
    root: r,
    words: deckWords.value,
    now: scheduleNowMs.value,
    scheduleMode: scheduleMode.value,
    activeGroup: getActiveGroup(),
    checkpoint: validCheckpoint.value,
    rotateExcludeWordIds: getRotateExcludeWordIds(),
    scheduled: schedulePreview.value ?? undefined,
  });
});

/** 配置弹层副文案：推荐配比=本组配比构成；专项=仅取该池（SPEC v1.0.7 §3.1） */
const configSubLine = computed(() => {
  if (scheduleMode.value !== "all") {
    return "专项突破 · 仅取该池就绪词";
  }
  return `智能配比构成：${formatHomeBreakdownLine(homePlan.value.breakdown)}`;
});

/** 进行中本组（列表/复测检查点）：主按钮直接恢复，不弹配置层 */
const resumePlan = computed(() => {
  const plan = homePlan.value;
  if (
    plan.primaryMode !== "continue-list" &&
    plan.primaryMode !== "continue-quiz"
  ) {
    return null;
  }
  return plan;
});

/** 主按钮：有未完成本组=直接恢复（标签沿用 homePlan）；否则「开始学习」弹配置层 */
const primaryCtaLabel = computed(() => {
  const plan = homePlan.value;
  if (
    plan.primaryMode === "continue-list" ||
    plan.primaryMode === "continue-quiz"
  ) {
    return plan.primaryLabel;
  }
  if (plan.primaryMode === "start") {
    return "开始学习";
  }
  return plan.primaryLabel;
});

const primaryCtaDisabled = computed(
  () => deckLoadError.value || homePlan.value.primaryMode === "empty"
);

/** 配置弹层确认键：按当前 mode/size 即时调度出的实际词数 */
const plannedCount = computed(
  () => schedulePreview.value?.wordIds.length ?? 0
);

const cooldownHint = computed(() => {
  if (scheduleMode.value !== "pool2") {
    return "";
  }
  return schedulePreview.value?.warning ?? "";
});

/** 配置区 2×2 宫格：推荐配比（黑底已选）+ 三词池卡，徽标/副行对齐 SPEC v1.0.7 §3.1 */
const poolCards = computed(() => {
  const rc = scheduleClassify.value?.readyCounts;
  const allPlanned = schedulePreview.value?.wordIds.length ?? 0;
  const identity: Record<ScheduleMode, string> = {
    all: "智能混排",
    pool2: "1/2",
    pool3: "0/2",
    pool1: "抽查",
  };
  const cards: Array<{
    mode: ScheduleMode;
    title: string;
    identityBadge: string;
    sub: string;
  }> = [
    {
      mode: "all",
      title: "推荐配比",
      identityBadge: "智能混排",
      sub: `智能混排 · 本轮 ${allPlanned} 词`,
    },
    {
      mode: "pool2",
      title: "待加强",
      identityBadge: "1/2",
      sub: `错词池 ${rc?.pool2 ?? 0} 词`,
    },
    {
      mode: "pool3",
      title: "陌生词",
      identityBadge: "0/2",
      sub: `未学 ${rc?.pool3 ?? 0} 词`,
    },
    {
      mode: "pool1",
      title: "保级抽检",
      identityBadge: "抽查",
      sub: `已掌握 ${rc?.pool1 ?? 0} 词`,
    },
  ];
  return cards.map((card) => ({
    ...card,
    badge: card.mode === scheduleMode.value ? "✓ 已选" : card.identityBadge,
  }));
});

const isCustomSize = computed(() => ![10, 20, 30].includes(groupSize.value));

const customDisplay = computed(() =>
  isCustomSize.value ? groupSize.value : customSize.value
);

function persist(next: StorageRoot) {
  saveAppStorageRoot(next);
}

function onOpenBrowse(target: "all" | "starred" = "all") {
  const query = target === "starred" ? "?starred=1" : "";
  uni.navigateTo({ url: `/pages/browse/browse${query}` });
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

function onOpenTextImport() {
  deckPickerOpen.value = false;
  textImportOpen.value = true;
}

function onCustomDeckCreated(deckId: string) {
  textImportOpen.value = false;
  onDeckSelect(deckId);
}

function onDeckSelect(
  deckId: string,
  options?: { promptSync?: boolean }
) {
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
    if (options?.promptSync !== false) {
      void maybePromptCrossDeckSync(deckId, prevDeckId);
    }
  }
}

function onTabChange(tab: HomeTabId) {
  activeTab.value = tab;
}

function onDeckSelectFromRank(deckId: string) {
  onDeckSelect(deckId, { promptSync: false });
  activeTab.value = "learn";
}

function onGoSpotCheck() {
  if (spotCheckDueCount.value <= 0) {
    return;
  }
  scheduleMode.value = "pool1";
  activeTab.value = "learn";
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

function enrollLongReviewIfNeeded(wordIds: string[]) {
  const r = ensureRoot();
  if (!isLongReviewEnabled(r.settings)) {
    return r;
  }
  const { progress, changed } = enrollLongReviewForWordIds(
    r.progress,
    wordIds,
    Date.now()
  );
  if (!changed) {
    return r;
  }
  const next = { ...r, progress, progressUpdatedAt: Date.now() };
  persist(next);
  return next;
}

function onDebtStart() {
  checkpointWarn.value = "";
  const cp = validCheckpoint.value;
  if (cp?.activeGroup.flowKind === "debt") {
    restoreGroupCheckpoint(cp, deckWords.value);
    uni.navigateTo({ url: "/pages/quiz/quiz" });
    return;
  }
  if (resumeDebtQuiz.value) {
    uni.navigateTo({ url: "/pages/quiz/quiz" });
    return;
  }
  const planned = debtSummary.value;
  if (planned.todayCount === 0) {
    return;
  }
  enrollLongReviewIfNeeded(planned.todayWordIds);
  const r = ensureRoot();
  startDebtQuizFlow({
    root: r,
    words: deckWords.value,
    wordIds: planned.todayWordIds,
    deckTotal: deckTotalCount.value,
    masteredBefore: verifiedMastered.value,
  });
  uni.navigateTo({ url: "/pages/quiz/quiz" });
}

function onPrimaryLearn() {
  checkpointWarn.value = "";
  const cp = validCheckpoint.value;
  if (cp) {
    restoreGroupCheckpoint(cp, deckWords.value);
    if (cp.phase === "quiz" || cp.phase === "quiz-feedback") {
      uni.navigateTo({ url: "/pages/quiz/quiz" });
      return;
    }
    uni.navigateTo({ url: "/pages/list/list" });
    return;
  }
  const active = getActiveGroup();
  if (active?.wordIds.length) {
    uni.navigateTo({ url: "/pages/list/list" });
    return;
  }
  const preview = schedulePreview.value;
  if (!preview || preview.wordIds.length === 0) {
    uni.showToast({ title: "暂无可用词", icon: "none" });
    return;
  }
  startFreshGroup(preview.wordIds);
}

function startFreshGroup(wordIds: string[]) {
  enrollLongReviewIfNeeded(wordIds);
  const r = ensureRoot();
  setActiveGroup({
    deckId: r.settings.deckId,
    mode: scheduleMode.value,
    wordIds,
  });
  uni.navigateTo({ url: "/pages/list/list" });
}

/** 主按钮：未完成本组直接恢复；否则打开配置弹层 */
function onPrimaryTap() {
  if (resumePlan.value) {
    onPrimaryLearn();
    return;
  }
  configSheetOpen.value = true;
}

/** 配置弹层确认：按当前 mode/size 抽新组（写入 activeGroup，见 SPEC §6.3） */
function onSheetConfirm() {
  configSheetOpen.value = false;
  const preview = schedulePreview.value;
  if (!preview || preview.wordIds.length === 0) {
    uni.showToast({ title: "暂无可用词", icon: "none" });
    return;
  }
  startFreshGroup(preview.wordIds);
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
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--bg);
}

.tab-body {
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  /* 底部预留 BottomTabBar 高度（6 + 46 + 6 + 1px 边框），避免滚动内容被标签栏遮挡 */
  padding-bottom: calc(60px + env(safe-area-inset-bottom));
  box-sizing: border-box;
}

/* 「学习」页签：纵向 flex，让主 CTA 始终贴底停靠在标签栏上方（矮屏/三键导航时不留大段空白） */
.tab-body--learn {
  display: flex;
  flex-direction: column;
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

.topbar-left {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

/* 品牌标 + BETA 角标：灰度期明确区别于正式版 */
.brand-mark {
  position: relative;
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
}

.brand-mark-q {
  color: var(--surface);
  font-size: 18px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.5px;
}

.brand-beta-tag {
  position: absolute;
  top: -7px;
  right: -15px;
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--ink);
  font-size: 8px;
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: 0.6px;
  white-space: nowrap;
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
  min-width: 0;
  flex: 0 1 auto;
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
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
}

.ms-hero {
  flex: 0 0 auto;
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
  background: var(--accent);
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
  background: var(--accent);
  color: var(--accent-contrast);
  border-radius: 10px;
  font-size: 12px;
  font-weight: 700;
  display: none;
}

.ms-banner.show {
  display: block;
}

.streak-line {
  margin-top: 10px;
  font-size: 12px;
  color: var(--ink-3);
  font-weight: 500;
  text-align: center;
  letter-spacing: 0.2px;
}

.streak-line--link {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

.streak-line-arrow {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-3);
  line-height: 1;
}

.caliber-line {
  margin-top: 6px;
  font-size: 11px;
  color: var(--ink-3);
  text-align: center;
  letter-spacing: 0.2px;
  font-variant-numeric: tabular-nums;
}

.hero-divider {
  margin-top: 14px;
  height: 1px;
  background: var(--line-soft);
}

.entry-cols {
  padding-top: 12px;
  display: flex;
  align-items: stretch;
}

.entry-col {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.entry-col--muted {
  opacity: 0.45;
}

.entry-col-divider {
  width: 1px;
  background: var(--line-soft);
  margin: 2px 12px;
}

.entry-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.entry-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.entry-sub {
  font-size: 11px;
  color: var(--ink-2);
}

.entry-arrow {
  font-size: 14px;
  color: var(--ink-2);
  flex-shrink: 0;
}

.plan-warn {
  display: block;
  font-size: 12px;
  color: var(--ink-2);
  margin-bottom: 6px;
}

.pool-section {
  flex: 0 0 auto;
  padding: 14px 16px 4px;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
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

.size-section {
  padding: 10px 16px 12px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  flex-shrink: 0;
}

.size-note {
  font-size: 12px;
  color: var(--ink-3);
  line-height: 1.4;
}

.cta-dock {
  /* 贴底停靠在 BottomTabBar 上方：内容不足时由 margin-top:auto 推到底，
     内容滚动（展开「调整本组」、矮屏）时以 sticky 吸在标签栏上方不被遮挡 */
  position: sticky;
  /* tab-body 的 padding-bottom 已让出标签栏高度，sticky 以内容盒为界，故 bottom: 0 即停在标签栏上方 */
  bottom: 0;
  z-index: 4;
  margin-top: auto;
  padding: 8px 16px 14px;
  flex-shrink: 0;
  background: var(--bg);
}

.deck-error-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
  padding: 9px 12px;
  border: 1px solid var(--miss-border, #dc2626);
  border-radius: var(--radius-sm, 8px);
  background: var(--miss-bg, #fef2f2);
}

.deck-error-text {
  font-size: 12px;
  font-weight: 600;
  color: var(--miss-pill-ink, #b91c1c);
}

.deck-error-retry {
  flex: 0 0 auto;
  margin: 0;
  padding: 5px 14px;
  font-size: 12px;
  font-weight: 700;
  border-radius: 999px;
  border: 1px solid var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
  line-height: 1.4;
}

.deck-error-retry::after {
  border: none;
}

/* 停靠按钮上方做一层柔和过渡，避免滚动内容被生硬截断 */
.cta-dock::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 100%;
  height: 14px;
  background: linear-gradient(to top, var(--bg), transparent);
  pointer-events: none;
}

.btn-cta {
  width: 100%;
  height: 58px;
  background: var(--accent);
  color: var(--accent-contrast);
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

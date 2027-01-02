<template>
  <DeviceShell>
    <view class="screen-list">
      <view class="topbar">
        <view class="topbar-col topbar-col--left">
          <NavHomeIconButton v-if="listSource !== 'report'" @tap="goBack" />
          <button v-else type="button" class="nav-link" @tap="goBack">
            ← 战报
          </button>
        </view>
        <view class="topbar-col topbar-col--center">
          <text v-if="listSource !== 'report'" class="list-title">
            本组 {{ wordIds.length }} 词
          </text>
        </view>
        <view class="topbar-col topbar-col--right">
          <text v-if="listSource === 'report'" class="stat-primary">{{
            reportTopRightLabel
          }}</text>
          <template v-else>
            <text class="stat-primary">
              已掌握 {{ groupStatsLive.masteredCount }} 个
            </text>
          </template>
        </view>
      </view>

      <view v-if="leadSettingsOpen" class="lead-settings-backdrop" @tap="closeLeadSettings" />

      <view class="ctrl-strip">
        <view
          class="lead-split-anchor"
          :class="{ 'lead-split-anchor--open': leadSettingsOpen }"
        >
          <view class="lead-split">
            <button type="button" class="lead-split-main" @tap="toggleLead">
              <text>{{ leadPlayLabel }}</text>
            </button>
            <view class="lead-split-divider" aria-hidden="true" />
            <button
              type="button"
              class="lead-split-config"
              @tap.stop="toggleLeadSettings"
            >
              {{ leadConfigSummary }}
            </button>
          </view>
          <LeadReadingSettingsPopover
            :open="leadSettingsOpen"
            :play-repeat="playRepeat"
            :pause-ms="pauseMs"
            @pick-repeat="onPickPlayRepeat"
            @pick-pause="onPickPauseMs"
          />
        </view>

        <view class="ctrl-strip-right">
          <button
            type="button"
            class="ctrl-toggle"
            :class="{ 'ctrl-toggle--on': showIpa }"
            @tap="toggleShowIpa"
          >
            音标
          </button>
          <button
            type="button"
            class="ctrl-toggle"
            :class="{ 'ctrl-toggle--on': showMeaning }"
            @tap="toggleShowMeaning"
          >
            释义
          </button>
          <button
            type="button"
            class="ctrl-toggle"
            :class="{ 'ctrl-toggle--on': showMnemonicGlobal }"
            @tap="toggleMnemonicGlobal"
          >
            助记
          </button>
        </view>
      </view>

      <view v-if="bootstrapError" class="bootstrap-error">
        <text class="bootstrap-error-title">词库加载失败</text>
        <text class="bootstrap-error-sub">本地词包读取异常或网络不可用，请重试</text>
        <button type="button" class="bootstrap-error-btn" @tap="bootstrapList">
          重新加载
        </button>
        <button type="button" class="bootstrap-error-ghost" @tap="goBack">
          返回首页
        </button>
      </view>

      <scroll-view
        v-else
        class="scan-scroll"
        scroll-y
        :scroll-into-view="scrollIntoView"
        scroll-with-animation
      >
        <template v-for="(wid, index) in wordIds" :key="wid">
          <view v-if="wordMap.has(wid)" :id="'row-' + wid">
            <ListScanRow
              :item="wordMap.get(wid)!"
              :ipa-text="ipaTextFor(wordMap.get(wid)!)"
              :index="index"
              :is-active="activeRowId === wid"
              :row-phase="rowPhase"
              :ipa-shown="ipaShownFor(wid)"
              :mean-shown="meanShownFor(wid)"
              :mnemonic-shown="mnemonicShownFor()"
              :is-starred="isStarred(wid)"
              :pool="poolFor(wid)"
              :valid-hits="validHitsFor(wid)"
              :human-attribution="humanAttributionFor(wid)"
              :root-label="rootLabelFor(wid)"
              @focus="onRowFocus(wid)"
              @mean="onRowMean(wid)"
              @master="onRowMaster(index, wid)"
              @star="onRowStar(wid)"
              @root="onOpenRoot(wid)"
            />
          </view>
        </template>
      </scroll-view>

      <view
        v-if="!bootstrapError && gestureHintVisible && !undoVisible"
        class="gesture-hint show"
      >
        <text>{{ gestureHintText }}</text>
      </view>

      <view v-if="!bootstrapError && undoVisible" class="undo-toast show">
        <text class="undo-text">{{ undoText }}</text>
        <button type="button" class="undo-btn" @tap="onUndo">撤回</button>
      </view>

      <view v-if="!bootstrapError" class="list-footer">
        <button
          type="button"
          class="btn-cta"
          :disabled="footerPrimaryDisabled"
          @tap="onFooterPrimary"
        >
          {{ footerPrimaryLabel }}
        </button>
      </view>

      <RootNetworkDrawer
        :open="rootDrawerOpen"
        :root-entry="rootEntry"
        :current-word-id="rootDrawerWordId"
        :words="packWords"
        :progress="storageRoot?.progress ?? []"
        :accent="phoneticSystem"
        @close="onCloseRoot"
      />
    </view>
  </DeviceShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onBackPress, onHide, onShow, onUnload } from "@dcloudio/uni-app";
import DeviceShell from "@/components/DeviceShell.vue";
import NavHomeIconButton from "@/components/NavHomeIconButton.vue";
import ListScanRow from "@/components/ListScanRow.vue";
import LeadReadingSettingsPopover from "@/components/LeadReadingSettingsPopover.vue";
import RootNetworkDrawer from "@/components/RootNetworkDrawer.vue";
import { loadDeck } from "@/adapters/deck/loadDeck";
import { playWordReading, prefetchGroup, setPlaybackContext, stop } from "@/adapters/audio";
import { humanAttributionForPlayback } from "@/adapters/audio/playbackState";
import type { HumanAttribution } from "@/adapters/audio/audioManifest";
import { playWordNonBlocking } from "@/composables/useNonBlockingWordAudio";
import {
  applyListSwipeUndo,
  getEffectivePool,
  getEffectiveValidHits,
  getProgressEntry,
  swipeMaster,
  toggleStar,
  updateSettings,
} from "@/core";
import type { ListSwipeUndoPayload, RootEntry, RootIndex, StorageRoot, WordItem } from "@/core/types";
import {
  getActiveGroup,
  setActiveGroup,
  updateActiveGroupWordIds,
  type ListSource,
} from "@/state/activeGroup";
import {
  computeGroupReportStats,
  isReportRemedialSlice,
  reportListTopRightLabel,
  sortReportSliceWordIds,
  type ReportListSlice,
} from "@/utils/reportGroupStats";
import {
  getStorageIO,
  initAppStorage,
  saveAppStorageRoot,
  storageRoot,
} from "@/state/appStorage";
import {
  readValidCheckpoint,
  restoreGroupCheckpoint,
  writeGroupCheckpoint,
} from "@/utils/groupCheckpointSync";
import type { GroupCheckpoint } from "@/core/groupCheckpoint";
import {
  countMasteredInDeck,
  countVerifiedMasteredInDeck,
} from "@/utils/deckMastered";
import { getLastQuizResult, initQuizSession } from "@/state/quizSession";
import {
  findWordInPack,
  getEffectivePauseMs,
  normalizePauseMs,
  pauseSecLabel,
  type PauseMsStep,
} from "@/utils/listUi";
import { usePhoneticSystem } from "@/composables/usePhoneticSystem";
import { useListMnemonicDisplay } from "@/composables/useListMnemonicDisplay";
import {
  bindH5Keydown,
  shouldIgnorePageShortcut,
  unbindH5Keydown,
} from "@/utils/h5PageKeyboard";

const wordIds = ref<string[]>([]);
const packWords = ref<WordItem[]>([]);
/** 词库加载失败：展示重试视图，避免整页空白 */
const bootstrapError = ref(false);
/** 本组存在未完成的验收检查点时，底部主按钮变为"继续验收" */
const resumeCheckpoint = ref<GroupCheckpoint | null>(null);
/** 经"继续验收"跳 quiz 时，阻止 list onHide 用 phase=list 覆盖 quiz 反馈态检查点 */
let suppressListCheckpointWrite = false;
const wordMap = computed(() => {
  const m = new Map<string, WordItem>();
  for (const w of packWords.value) m.set(w.id, w);
  return m;
});

const masteredTotal = ref(0);
const leadReading = ref(false);
const activeRowId = ref<string | null>(null);
const rowPhase = ref<"" | "listen" | "pause">("");
const scrollIntoView = ref("");

/** 仅本次进入页面时浮层轻提示一次，不占据列表首屏空间 */
let gestureHintArmed = false;
const gestureHintVisible = ref(false);
let gestureHintTimer: ReturnType<typeof setTimeout> | null = null;

const gestureHintText = computed(() =>
  listSource.value === "report"
    ? "← 左滑标已掌握 · 右滑标重点 →"
    : "← 左滑掌握 · 右滑标重点 →"
);

function armGestureHint() {
  if (gestureHintArmed) return;
  gestureHintArmed = true;
  gestureHintTimer = setTimeout(() => {
    gestureHintVisible.value = true;
    gestureHintTimer = setTimeout(() => {
      gestureHintVisible.value = false;
    }, 2400);
  }, 320);
}

function dismissGestureHint() {
  gestureHintVisible.value = false;
  if (gestureHintTimer) clearTimeout(gestureHintTimer);
  gestureHintTimer = null;
}

interface PendingSwipeUndo {
  undo: ListSwipeUndoPayload;
  text: string;
  timer: ReturnType<typeof setTimeout>;
}

const UNDO_TOAST_MS = 2800;
const UNDO_STACK_MAX = 5;

/** 多级撤回栈：连续左滑不互相覆盖，每条自带 2.8s 过期窗口，LIFO 撤回 */
const undoStack = ref<PendingSwipeUndo[]>([]);
const undoVisible = computed(() => undoStack.value.length > 0);
const undoText = computed(
  () => undoStack.value[undoStack.value.length - 1]?.text ?? ""
);

function removeUndoEntry(entry: PendingSwipeUndo) {
  clearTimeout(entry.timer);
  undoStack.value = undoStack.value.filter((e) => e !== entry);
}

function showUndoToast(text: string, undo: ListSwipeUndoPayload) {
  const entry: PendingSwipeUndo = {
    undo,
    text,
    timer: setTimeout(() => removeUndoEntry(entry), UNDO_TOAST_MS),
  };
  if (undoStack.value.length >= UNDO_STACK_MAX) {
    removeUndoEntry(undoStack.value[0]);
  }
  undoStack.value = [...undoStack.value, entry];
}

let leadGen = 0;
const timerIds: ReturnType<typeof setTimeout>[] = [];

const settings = computed(() => storageRoot.value?.settings);

const playRepeat = computed(() => settings.value?.playRepeat ?? 2);
const pauseMs = computed(() => normalizePauseMs(settings.value?.pauseMs));
const showIpa = computed(() => settings.value?.showIpa ?? true);
const showMeaning = computed(() => settings.value?.showMeaning ?? true);
const leadSettingsOpen = ref(false);
/** 全局「释义」关闭后，用户点「点击查看」单独揭开的词条 */
const revealedMeanIds = ref(new Set<string>());

const leadConfigSummary = computed(
  () => `${playRepeat.value}x · ${pauseSecLabel(pauseMs.value)} ▾`
);

const leadPlayLabel = computed(() => {
  if (!leadReading.value) return "▶ 领读";
  return "■ 领读中";
});
const { phoneticSystem, ipaFor: ipaTextFor } = usePhoneticSystem();

const packRoots = ref<RootIndex>({});
const rootDrawerOpen = ref(false);
const rootDrawerWordId = ref("");
const rootDrawerRootId = ref("");

const rootEntry = computed<RootEntry | null>(() => {
  const rid = rootDrawerRootId.value;
  if (!rid) return null;
  return packRoots.value[rid] ?? null;
});

function rootLabelFor(wid: string): string {
  const item = wordMap.value.get(wid);
  const rid = item?.rootId;
  if (!rid) return "";
  const entry = packRoots.value[rid];
  if (!entry || entry.words.length < 2) return "";
  return `词根：${entry.root}（${entry.meaning}）· ${entry.words.length} 词`;
}

function onOpenRoot(wid: string) {
  const item = wordMap.value.get(wid);
  const rid = item?.rootId;
  if (!rid) return;
  const entry = packRoots.value[rid];
  if (!entry || entry.words.length < 2) return;
  rootDrawerWordId.value = wid;
  rootDrawerRootId.value = rid;
  rootDrawerOpen.value = true;
  stop();
}

function onCloseRoot() {
  rootDrawerOpen.value = false;
}

/** 仅当该词最近一次实际播放的是真人录音时返回署名，用于行内「真人」微标 */
function humanAttributionFor(wid: string): HumanAttribution | null {
  return humanAttributionForPlayback(wid);
}

let scheduleMode: import("@/core/types").ScheduleMode = "all";
let deckId = "challenge_100";
let deckTotalCount = 100;
const listSource = ref<ListSource>("home");
const reportSlice = ref<ReportListSlice | undefined>(undefined);

const {
  showMnemonicGlobal,
  resetForReportSlice,
  mnemonicShownFor,
  toggleMnemonicGlobal,
} = useListMnemonicDisplay(listSource);

const reportTopRightLabel = computed(() => {
  if (!reportSlice.value) {
    return `本组全部 · ${wordIds.value.length} 词`;
  }
  const deckMastered =
    reportSlice.value === "deck_all_sorted"
      ? { mastered: masteredTotal.value, total: deckTotalCount }
      : undefined;
  return reportListTopRightLabel(
    reportSlice.value,
    wordIds.value.length,
    deckMastered
  );
});

const groupStatsLive = computed(() =>
  computeGroupReportStats({
    progress: storageRoot.value?.progress ?? [],
    groupWordIds: wordIds.value,
  })
);

const footerPrimaryLabel = computed(() => {
  if (resumeCheckpoint.value?.quizSession) {
    const s = resumeCheckpoint.value.quizSession;
    const current = Math.min((s.index ?? 0) + 1, s.initialGroupSize);
    return `继续验收 · 第 ${current}/${s.initialGroupSize} 词 →`;
  }
  if (listSource.value === "report") {
    if (
      isReportRemedialSlice(reportSlice.value) &&
      wordIds.value.length > 0
    ) {
      return `针对这 ${wordIds.value.length} 词补测 →`;
    }
    return "返回战报";
  }
  return "开始 4 选 1 验收 →";
});

/** 普通学习态下整组为空（如专练词被左滑清空）时禁用 CTA，避免空组覆盖上下文 */
const footerPrimaryDisabled = computed(
  () =>
    listSource.value !== "report" &&
    !resumeCheckpoint.value &&
    wordIds.value.length === 0
);

function ensureRoot(): StorageRoot {
  return initAppStorage();
}

function refreshMasteredBadge() {
  const root = ensureRoot();
  const ids = new Set(packWords.value.map((w) => w.id));
  masteredTotal.value = countMasteredInDeck(root.progress, ids);
}

function poolFor(wid: string) {
  return getEffectivePool(ensureRoot().progress, wid);
}

function validHitsFor(wid: string) {
  return getEffectiveValidHits(ensureRoot().progress, wid);
}

function isStarred(wid: string) {
  return getProgressEntry(ensureRoot().progress, wid)?.isStarred ?? false;
}

/** 音标只由右上角开关控制；释义关闭时允许点击「点击查看」单行揭开 */
function ipaShownFor(_wid: string) {
  return showIpa.value;
}

function meanShownFor(wid: string) {
  return showMeaning.value || revealedMeanIds.value.has(wid);
}

function clearTimers() {
  timerIds.forEach((t) => clearTimeout(t));
  timerIds.length = 0;
}

function stopLeadReading() {
  leadGen += 1;
  leadReading.value = false;
  rowPhase.value = "";
  leadSettingsOpen.value = false;
  clearTimers();
  stop();
}

function sleep(ms: number, gen: number): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      if (gen === leadGen) resolve();
    }, ms);
    timerIds.push(t);
  });
}

function scrollToRow(id: string | null) {
  if (!id) return;
  scrollIntoView.value = "";
  setTimeout(() => {
    scrollIntoView.value = `row-${id}`;
  }, 30);
}

async function playShadowCycle(
  item: WordItem,
  repeat: number,
  targetId: string,
  onComplete?: () => void,
  opts?: { leadMode?: boolean }
) {
  const gen = leadGen;
  const leadMode = opts?.leadMode ?? true;
  const stale = () => gen !== leadGen || (leadMode && !leadReading.value);

  const groupList = wordIds.value
    .map((id) => wordMap.value.get(id))
    .filter((w): w is WordItem => !!w);
  const idx = groupList.findIndex((w) => w.id === item.id);
  setPlaybackContext(groupList, idx);

  const pause = getEffectivePauseMs(item.word, pauseMs.value);
  for (let pass = 1; pass <= repeat; pass++) {
    if (stale()) return;
    rowPhase.value = "listen";
    try {
      // 一轮 = 一遍完整朗读；双读由 playRepeat 控制，避免与「双读·跟读留白」叠乘
      await playWordReading(item, {
        accent: phoneticSystem.value,
        doubleRead: false,
        onPhase: (phase) => {
          if (stale()) return;
          rowPhase.value = phase === "gap" || phase === "tail" ? "pause" : "listen";
        },
      });
    } catch (e) {
      console.warn("[list] lead play failed", e);
    }
    if (stale()) return;
    if (pass < repeat) {
      rowPhase.value = "pause";
      await sleep(pause, gen);
      if (stale()) return;
    }
  }
  rowPhase.value = "";
  onComplete?.();
}

function startLeadFromId(
  startId: string | null,
  opts?: { scroll?: boolean }
) {
  const list = wordIds.value
    .map((id) => wordMap.value.get(id))
    .filter((w): w is WordItem => !!w);
  if (list.length === 0) {
    stopLeadReading();
    return;
  }
  let target = list[0];
  if (startId) {
    const found = list.find((w) => w.id === startId);
    if (found) target = found;
  } else if (activeRowId.value) {
    const found = list.find((w) => w.id === activeRowId.value);
    if (found) target = found;
  }

  leadGen += 1;
  const gen = leadGen;
  leadReading.value = true;
  activeRowId.value = target.id;
  if (opts?.scroll !== false) scrollToRow(target.id);

  void playShadowCycle(
    target,
    playRepeat.value,
    target.id,
    () => {
    if (gen !== leadGen || !leadReading.value) return;
    const curList = wordIds.value
      .map((id) => wordMap.value.get(id))
      .filter((w): w is WordItem => !!w);
    const curIdx = curList.findIndex((w) => w.id === target.id);
    const nextItem = curList[curIdx + 1];
    if (!nextItem) {
      stopLeadReading();
      return;
    }
    startLeadFromId(nextItem.id);
  },
    { leadMode: true }
  );
}

function toggleLead() {
  if (leadReading.value) {
    stopLeadReading();
  } else {
    startLeadFromId(activeRowId.value);
  }
}

function persistSettings(patch: Partial<StorageRoot["settings"]>) {
  const now = Date.now();
  const next = updateSettings(ensureRoot(), patch, now);
  saveAppStorageRoot(next);
}

function closeLeadSettings() {
  leadSettingsOpen.value = false;
}

function toggleLeadSettings() {
  leadSettingsOpen.value = !leadSettingsOpen.value;
}

function onPickPlayRepeat(n: 1 | 2 | 3) {
  if (n === playRepeat.value) return;
  persistSettings({ playRepeat: n });
}

function onPickPauseMs(ms: PauseMsStep) {
  const stored = settings.value?.pauseMs;
  const normalized = normalizePauseMs(stored);
  if (ms === normalized && stored === ms) return;
  persistSettings({ pauseMs: ms });
}

function toggleShowIpa() {
  persistSettings({ showIpa: !showIpa.value });
}

function toggleShowMeaning() {
  persistSettings({ showMeaning: !showMeaning.value });
  revealedMeanIds.value = new Set();
}

function onRowFocus(wid: string) {
  const item = wordMap.value.get(wid);
  if (!item) return;
  activeRowId.value = wid;
  // 用户点词只发音，不滚动列表；只有领读自动推进时才跟随滚动
  if (leadReading.value) {
    startLeadFromId(wid, { scroll: false });
  } else {
    leadGen += 1;
    const groupList = wordIds.value
      .map((id) => wordMap.value.get(id))
      .filter((w): w is WordItem => !!w);
    const idx = groupList.findIndex((w) => w.id === wid);
    setPlaybackContext(groupList, idx);
    stop();
    playWordNonBlocking(item, { accent: phoneticSystem.value });
  }
}

function onRowMean(wid: string) {
  activeRowId.value = wid;
  // 全局释义开启时点行不关闭功能；仅在全局关闭时允许单行揭开/收回
  if (showMeaning.value) return;
  const next = new Set(revealedMeanIds.value);
  if (next.has(wid)) next.delete(wid);
  else next.add(wid);
  revealedMeanIds.value = next;
}

function onRowMaster(index: number, wid: string) {
  dismissGestureHint();
  const wasLeading = leadReading.value && activeRowId.value === wid;
  const root = ensureRoot();
  const words = packWords.value;
  const freezeGroup = listSource.value === "report";
  const scope = getActiveGroup()?.practiceScope;
  const nextGroupPreview = wordIds.value.filter((id) => id !== wid);
  const replenishCandidateIds = scope?.orderedCandidateIds.filter(
    (id) => !nextGroupPreview.includes(id)
  );
  const result = swipeMaster({
    root,
    words,
    groupWordIds: wordIds.value,
    wordId: wid,
    index,
    mode: scheduleMode,
    now: Date.now(),
    freezeGroup,
    replenishCandidateIds,
  });
  saveAppStorageRoot(result.root);
  let nextIds = result.groupWordIds;
  if (freezeGroup && reportSlice.value) {
    nextIds = sortReportSliceWordIds(
      result.root.progress,
      nextIds,
      reportSlice.value
    );
  }
  wordIds.value = nextIds;
  updateActiveGroupWordIds(nextIds);
  refreshMasteredBadge();

  const removed = wordMap.value.get(wid);
  const repl =
    result.replenishedWordId && findWordInPack(words, result.replenishedWordId);

  if (activeRowId.value === wid) {
    activeRowId.value = null;
    rowPhase.value = "";
    clearTimers();
    stop();
  }

  const toast = freezeGroup
    ? removed
      ? `已掌握「${removed.word}」`
      : "已标记掌握"
    : repl && removed
      ? `已掌握「${removed.word}」并补入「${repl.word}」`
      : `已掌握「${removed?.word ?? wid}」`;
  showUndoToast(toast, result.undo);

  if (wasLeading) {
    const list = wordIds.value;
    const nextId = list[Math.min(index, list.length - 1)] ?? list[0];
    if (nextId) startLeadFromId(nextId);
    else stopLeadReading();
  }
}

function onRowStar(wid: string) {
  dismissGestureHint();
  const now = Date.now();
  const next = toggleStar({ root: ensureRoot(), wordId: wid, now });
  saveAppStorageRoot(next);
}

function onUndo() {
  const entry = undoStack.value[undoStack.value.length - 1];
  if (!entry) return;
  removeUndoEntry(entry);
  const now = Date.now();
  const undone = applyListSwipeUndo({
    root: ensureRoot(),
    groupWordIds: wordIds.value,
    undo: entry.undo,
    now,
  });
  saveAppStorageRoot(undone.root);
  wordIds.value = undone.groupWordIds;
  updateActiveGroupWordIds(undone.groupWordIds);
  refreshMasteredBadge();
}

function goBack() {
  stopLeadReading();
  if (listSource.value === "report") {
    uni.navigateBack();
    return;
  }
  uni.reLaunch({ url: "/pages/index/index" });
}

/** 从列表直接恢复未完成的验收检查点（与首页主 CTA 同一恢复函数） */
function resumeQuizFromList() {
  const cp = resumeCheckpoint.value;
  if (!cp || packWords.value.length === 0) {
    return;
  }
  stopLeadReading();
  suppressListCheckpointWrite = true;
  restoreGroupCheckpoint(cp, packWords.value);
  uni.navigateTo({ url: "/pages/quiz/quiz" });
}

function onFooterPrimary() {
  if (resumeCheckpoint.value) {
    resumeQuizFromList();
    return;
  }
  if (listSource.value === "report") {
    if (
      isReportRemedialSlice(reportSlice.value) &&
      wordIds.value.length > 0
    ) {
      startRemedialQuiz();
      return;
    }
    goBack();
    return;
  }
  enterQuiz();
}

function startRemedialQuiz() {
  stopLeadReading();
  const root = ensureRoot();
  const words = wordIds.value
    .map((id) => findWordInPack(packWords.value, id))
    .filter((w): w is WordItem => w != null);
  if (words.length === 0) {
    uni.showToast({ title: "暂无词条", icon: "none" });
    return;
  }
  const deckIds = new Set(packWords.value.map((w) => w.id));
  const lastReport = getLastQuizResult();
  initQuizSession({
    deckId,
    deckTotal: deckTotalCount,
    // 里程碑口径必须是全词书的"验收掌握"，不能用本补测小集合，否则节点会重复误报
    masteredBefore: countVerifiedMasteredInDeck(root.progress, deckIds),
    wordIds: [...wordIds.value],
    words,
    progress: root.progress,
    scheduleMode,
    reportAnchorGroupWordIds: lastReport?.groupWordIds,
    reportAnchorPromoWordIds: lastReport?.promoWordIds,
  });
  uni.navigateTo({ url: "/pages/quiz/quiz" });
}

function enterQuiz() {
  stopLeadReading();
  const root = ensureRoot();
  const words = wordIds.value
    .map((id) => findWordInPack(packWords.value, id))
    .filter((w): w is WordItem => w != null);
  if (words.length === 0) {
    // 必须在覆盖 activeGroup 之前拦截：空组写入会丢掉 practiceScope/source 等上下文
    uni.showToast({ title: "本组无词", icon: "none" });
    return;
  }
  // 保留浏览/首错专练写入的 practiceScope、source、reportSlice，
  // 否则战报"继续专练 N 词"与子轮归属会退化成普通再来一组
  const previousGroup = getActiveGroup();
  setActiveGroup({
    deckId,
    mode: scheduleMode,
    wordIds: [...wordIds.value],
    ...(previousGroup?.source ? { source: previousGroup.source } : {}),
    ...(previousGroup?.reportSlice ? { reportSlice: previousGroup.reportSlice } : {}),
    ...(previousGroup?.practiceScope
      ? { practiceScope: previousGroup.practiceScope }
      : {}),
  });
  // 里程碑 before/after 同为全词书"验收掌握"口径，避免每组重复误报
  const allDeckIds = new Set(packWords.value.map((w) => w.id));
  initQuizSession({
    deckId,
    deckTotal: deckTotalCount,
    masteredBefore: countVerifiedMasteredInDeck(root.progress, allDeckIds),
    wordIds: [...wordIds.value],
    words,
    progress: root.progress,
    scheduleMode,
  });
  uni.navigateTo({ url: "/pages/quiz/quiz" });
}

/** 进入列表仅重置本页临时揭示，不覆盖用户默认音标/释义偏好 */
function resetEntryDisplayDefaults() {
  revealedMeanIds.value = new Set();
}

/** 识别与当前列表同组的未完成验收检查点（quiz / quiz-feedback） */
function detectResumeCheckpoint() {
  resumeCheckpoint.value = null;
  const root = storageRoot.value ?? initAppStorage();
  const cp = readValidCheckpoint({
    io: getStorageIO(),
    root,
    words: packWords.value,
  });
  if (
    cp &&
    cp.quizSession &&
    (cp.phase === "quiz" || cp.phase === "quiz-feedback") &&
    cp.activeGroup.deckId === deckId &&
    cp.activeGroup.wordIds.length === wordIds.value.length &&
    cp.activeGroup.wordIds.every((id, i) => id === wordIds.value[i])
  ) {
    resumeCheckpoint.value = cp;
  }
}

async function bootstrapList() {
  const group = getActiveGroup();
  if (!group) {
    uni.reLaunch({ url: "/pages/index/index" });
    return;
  }
  deckId = group.deckId;
  scheduleMode = group.mode;
  wordIds.value = [...group.wordIds];
  listSource.value = group.source ?? "home";
  reportSlice.value = group.reportSlice;
  resetForReportSlice(group.reportSlice);
  bootstrapError.value = false;

  try {
    const pack = await loadDeck(group.deckId);
    packWords.value = pack.words;
    packRoots.value = pack.roots ?? {};
    deckTotalCount = pack.meta.totalCount;
    refreshMasteredBadge();
    detectResumeCheckpoint();

    const groupItems = wordIds.value
      .map((id) => wordMap.value.get(id))
      .filter((w): w is WordItem => !!w);
    await prefetchGroup(groupItems);
  } catch (err) {
    console.error("[list] deck bootstrap failed", group.deckId, err);
    bootstrapError.value = true;
  }
}

function onListKeydown(e: KeyboardEvent) {
  if (!listPageActive) return;
  if (rootDrawerOpen.value || leadSettingsOpen.value) return;
  if (shouldIgnorePageShortcut(e)) return;

  const list = wordIds.value
    .map((id) => wordMap.value.get(id))
    .filter((w): w is WordItem => !!w);
  const targetItem = activeRowId.value
    ? list.find((w) => w.id === activeRowId.value) ?? list[0]
    : list[0];
  const realIdx = targetItem
    ? wordIds.value.findIndex((id) => id === targetItem.id)
    : -1;

  if (e.key.toLowerCase() === "l") {
    toggleLead();
  } else if (e.code === "Space" && targetItem) {
    e.preventDefault();
    onRowFocus(targetItem.id);
  } else if ((e.key === "ArrowLeft" || e.key.toLowerCase() === "x") && realIdx !== -1) {
    e.preventDefault();
    onRowMaster(realIdx, wordIds.value[realIdx]);
  } else if ((e.key === "ArrowRight" || e.key.toLowerCase() === "s") && realIdx !== -1) {
    e.preventDefault();
    onRowStar(wordIds.value[realIdx]);
  } else if (e.key.toLowerCase() === "z") {
    onUndo();
  }
}

let listPageActive = false;

/** App 侧滑返回与左滑掌握冲突：列表页关闭 popGesture（pages.json + 运行时双保险） */
function disableListPopGesture(): void {
  if (typeof plus === "undefined" || !plus.webview) return;
  try {
    const wv = plus.webview.currentWebview();
    wv?.setStyle({ popGesture: "none" as const });
  } catch {
    /* ignore */
  }
}

onShow(() => {
  listPageActive = true;
  suppressListCheckpointWrite = false;
  resetEntryDisplayDefaults();
  void bootstrapList();
  armGestureHint();
  disableListPopGesture();
  bindH5Keydown(onListKeydown);
});

onHide(() => {
  listPageActive = false;
  unbindH5Keydown(onListKeydown);
  rootDrawerOpen.value = false;
  dismissGestureHint();
  stopLeadReading();
  const root = storageRoot.value ?? initAppStorage();
  // 经"继续验收"跳 quiz 时不能用 phase=list 覆盖磁盘上的 quiz/quiz-feedback 检查点
  if (!suppressListCheckpointWrite && getActiveGroup() && packWords.value.length) {
    writeGroupCheckpoint({
      io: getStorageIO(),
      root,
      words: packWords.value,
      phase: "list",
    });
  }
});

onUnload(() => {
  listPageActive = false;
  unbindH5Keydown(onListKeydown);
  stopLeadReading();
  dismissGestureHint();
});

// 系统返回键优先关闭本页浮层（词根抽屉/领读设置），其余走默认返回
onBackPress(() => {
  if (rootDrawerOpen.value) {
    rootDrawerOpen.value = false;
    return true;
  }
  if (leadSettingsOpen.value) {
    closeLeadSettings();
    return true;
  }
  return false;
});

watch(phoneticSystem, () => {
  const items = wordIds.value
    .map((id) => wordMap.value.get(id))
    .filter((w): w is WordItem => !!w);
  if (items.length > 0) void prefetchGroup(items);
});
</script>

<style scoped>
.screen-list {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  overflow: hidden;
  position: relative;
  background: var(--bg);
}

.topbar {
  height: 48px;
  padding: 0 12px;
  border-bottom: 1px solid var(--line);
  display: grid;
  grid-template-columns: 72px 1fr minmax(88px, 38%);
  align-items: center;
  column-gap: 6px;
  flex-shrink: 0;
  background: var(--surface);
}

.topbar-col--left {
  justify-self: start;
}

.topbar-col--center {
  justify-self: center;
  min-width: 0;
  text-align: center;
}

.topbar-col--right {
  justify-self: end;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 1px;
  min-width: 0;
}

.nav-link {
  border: none;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  padding: 8px 0;
  margin: 0;
  line-height: 1;
}

.nav-link::after {
  border: none;
}

.list-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.2;
  white-space: nowrap;
}

.stat-primary {
  font-size: 13px;
  font-weight: 800;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
  white-space: nowrap;
}

.lead-settings-backdrop {
  position: fixed;
  inset: 0;
  z-index: 24;
  background: transparent;
}

.ctrl-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--hairline);
  background: var(--bg);
  flex-shrink: 0;
  /* 不设置 z-index：避免形成层叠上下文，把 popover 压在全屏 backdrop 之下 */
}

.lead-split-anchor {
  position: relative;
  flex-shrink: 0;
}

.lead-split-anchor--open {
  z-index: 26;
}

.lead-split {
  display: flex;
  align-items: stretch;
  height: 36px;
  border-radius: 10px;
  background: var(--accent);
  color: var(--accent-contrast);
  overflow: hidden;
}

.lead-split-main,
.lead-split-config {
  margin: 0;
  padding: 0 12px;
  border: none;
  background: transparent;
  color: var(--accent-contrast);
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.lead-split-main::after,
.lead-split-config::after {
  border: none;
}

.lead-split-main {
  padding-right: 10px;
}

.lead-split-config {
  padding-left: 10px;
  font-size: 12px;
  font-weight: 500;
  opacity: 0.95;
}

.lead-split-divider {
  width: 1px;
  align-self: stretch;
  margin: 8px 0;
  background: currentColor;
  opacity: 0.25;
  flex-shrink: 0;
}

.ctrl-strip-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.ctrl-toggle {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink-3);
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  height: 36px;
  min-width: 0;
  padding: 0 10px;
  margin: 0;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
}

.ctrl-toggle::after {
  border: none;
}

.ctrl-toggle--on {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
  font-weight: 700;
}

.gesture-hint {
  position: absolute;
  left: 50%;
  bottom: 96px;
  width: max-content;
  max-width: calc(100% - 32px);
  transform: translateX(-50%);
  padding: 6px 12px;
  border: 1px solid var(--hairline);
  border-radius: 999px;
  background: rgba(245, 245, 247, 0.96);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
  color: var(--ink-2);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.2px;
  white-space: nowrap;
  pointer-events: none;
  z-index: 7;
  opacity: 0;
  transition: opacity 0.25s ease;
}

.gesture-hint.show {
  opacity: 1;
}

.scan-scroll {
  flex: 1;
  height: 0;
  padding-bottom: 104px;
  background: var(--surface);
}

.undo-toast {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 84px;
  height: 40px;
  padding: 0 14px;
  background: var(--ink);
  color: var(--accent-contrast);
  border-radius: var(--radius-sm);
  display: none;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
  z-index: 8;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.14);
}

.undo-toast.show {
  display: flex;
}

.undo-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-right: 8px;
}

.undo-btn {
  background: #ffffff;
  color: var(--ink);
  border: none;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  padding: 4px 9px;
}

.list-footer {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 10px 16px calc(16px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.96);
  z-index: 6;
}

.list-footer .btn-cta {
  height: 54px;
}

.btn-cta {
  width: 100%;
  background: var(--accent);
  color: var(--accent-contrast);
  border: 1.5px solid var(--accent);
  border-radius: var(--radius-md);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.4px;
}

.btn-cta:active {
  opacity: 0.85;
}

.btn-cta[disabled] {
  opacity: 0.4;
  pointer-events: none;
}

.bootstrap-error {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 32px 28px;
  text-align: center;
}

.bootstrap-error-title {
  font-size: 17px;
  font-weight: 800;
  color: var(--ink);
}

.bootstrap-error-sub {
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink-3);
  margin-bottom: 6px;
}

.bootstrap-error-btn {
  width: 200px;
  height: 44px;
  margin: 0;
  border-radius: 12px;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 15px;
  font-weight: 700;
  line-height: 44px;
}

.bootstrap-error-btn::after {
  border: none;
}

.bootstrap-error-ghost {
  width: 200px;
  height: 40px;
  margin: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 600;
  line-height: 40px;
}

.bootstrap-error-ghost::after {
  border: none;
}
</style>
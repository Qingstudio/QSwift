<template>
  <DeviceShell>
    <view v-if="pageError" class="quiz-fallback">
      <text class="quiz-fallback-title">答题页加载失败</text>
      <text class="quiz-fallback-sub">词库读取异常，请重试或返回列表</text>
      <button type="button" class="quiz-fallback-btn" @tap="retryQuizBootstrap">重新加载</button>
      <button type="button" class="quiz-fallback-ghost" @tap="goBackToList">返回列表</button>
    </view>
    <view v-else-if="debtCompleteVisible" class="screen-quiz screen-quiz--done">
      <DebtClearCompleteCard
        @continue-free="onDebtContinueFree"
        @home="onDebtGoHome"
      />
    </view>
    <view v-else-if="!currentWord" class="quiz-fallback">
      <text class="quiz-fallback-sub">正在准备题目…</text>
    </view>
    <view v-else class="screen-quiz">
      <view class="sr-only" aria-live="polite" role="status">{{ liveAnnouncement }}</view>
      <QuizHeader
        :progress-text="stepLabel"
        :progress-percent="railPercent"
        :blind-listen="blindListen"
        @close="onClose"
        @toggle-blind="onToggleBlindListen"
        @open-settings="rhythmSheetOpen = true"
      />

      <QuizRhythmSheet :open="rhythmSheetOpen" @close="rhythmSheetOpen = false" />

      <view class="quiz-body">
        <WordStageCard
          v-if="!spellingGateActive"
          :layout="optionLayout"
          :word="currentWord.word"
          :ipa="currentIpa"
          :accent="effectiveAccent"
          :word-font-size="wordFontSize"
          :syllable-nodes="syllableNodes"
          :show-syllable="showSyllableRow"
          :show-ipa="showFaceIpa"
          :ipa-masked="ipaMasked"
          :face-hidden="faceHidden"
          :is-star="isStarWord"
          :requeue-pending="requeuePending"
          :mnemonic-visible="mnemonicVisible"
          :mnemonic-text="mnemonicText"
          :rare-meanings="feedbackRareMeanings"
          :example="feedbackExample"
          :stage-feedback="stageFeedbackLine"
          @replay="onWordFaceTap"
          @slow="onSlowRead"
          @reveal-ipa="onRevealIpa"
        />

        <SpellingGatePanel
          v-if="spellingGateActive"
          :word="currentWord.word"
          :meaning-text="spellingGateMeaning"
          :ipa="showFaceIpa ? currentIpa : undefined"
          @pass="onSpellingGatePass"
          @skip="onSpellingGateSkip"
          @play-once="onSpellingGatePlayOnce"
        />

        <view v-else class="quiz-options">
          <FeedbackAutoNextFrame
            :active="autoNextProgressVisible"
            :running="autoNextRunning"
            :duration-ms="autoNextDurationMs"
            @interrupt="cancelAutoNext"
          >
            <QuizRecallOptionGate
              :enabled="recallBeforeOptions"
              :revealed="optionsRevealed"
              @reveal="revealRecallOptions"
            >
              <view
                class="options-frame"
                :class="{ 'is-locked': directOptionPickBlocked }"
              >
                <OptionListView
                  v-if="optionLayout === 'list'"
                  :options="options"
                  :states="optionStates"
                  :captions="optionCaptions"
                  :distractor-words="distractorWords"
                  :show-desktop-key-hint="showDesktopKeyHint"
                  @pick="onOptionIndexTap"
                />
                <OptionGridView
                  v-else
                  :options="options"
                  :states="optionStates"
                  :captions="optionCaptions"
                  @pick="onOptionIndexTap"
                />
              </view>
            </QuizRecallOptionGate>
          </FeedbackAutoNextFrame>
        </view>
      </view>

      <QuizActionBar
        v-if="!spellingGateActive"
        :answer-phase="answerPhase"
        :give-up-label="giveUpButtonLabel"
        :blind-hint-only="blindListen && blindHintStep === 0"
        :blind-spelling-revealed="blindListen && blindHintStep === 1"
        :can-undo="canUndoLastJudgment"
        :can-slip-correct="canSlipCorrect"
        @fuzzy="onFuzzy"
        @give-up="onGiveUp"
        @secondary="onAnswerSecondary"
        @undo="onUndoLastJudgment"
        @next="onNextWordTap"
      />
    </view>
  </DeviceShell>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { onBackPress, onHide, onShow, onUnload } from "@dcloudio/uni-app";
import DeviceShell from "@/components/DeviceShell.vue";
import QuizHeader from "@/components/quiz/QuizHeader.vue";
import WordStageCard from "@/components/quiz/WordStageCard.vue";
import OptionListView, {
  type QuizOptionItem,
} from "@/components/quiz/OptionListView.vue";
import OptionGridView from "@/components/quiz/OptionGridView.vue";
import QuizActionBar from "@/components/quiz/QuizActionBar.vue";
import FeedbackAutoNextFrame from "@/components/FeedbackAutoNextFrame.vue";
import QuizRecallOptionGate from "@/components/QuizRecallOptionGate.vue";
import QuizRhythmSheet from "@/components/QuizRhythmSheet.vue";
import SpellingGatePanel from "@/components/quiz/SpellingGatePanel.vue";
import DebtClearCompleteCard from "@/components/quiz/DebtClearCompleteCard.vue";
import {
  startFreeBrushFromDebt,
  useQuizSessionHeaderProgress,
} from "@/composables/useQuizSession";
import { useFeedbackAutoNext } from "@/composables/useFeedbackAutoNext";
import { useQuizAccent } from "@/composables/useQuizAccent";
import { useQuizAudio } from "@/composables/useQuizAudio";
import { useQuizOptions } from "@/composables/useQuizOptions";
import { useQuizCheckpoint } from "@/composables/useQuizCheckpoint";
import { useQuizKeyboard } from "@/composables/useQuizKeyboard";
import {
  buildQuizUndoFrame,
  restoreQuizJudgmentUndo,
} from "@/composables/useQuizJudgmentUndo";
import { cancelInFlightWordAudio } from "@/composables/useNonBlockingWordAudio";
import { stop } from "@/adapters/audio";
import { loadDeck } from "@/adapters/deck/loadDeck";
import {
  applyForgotRollback,
  applyProgressChange,
  getProgressEntry,
  judgeAnswer,
  makeProgressSnapshot,
  resetProgressToFresh,
  applyLongReviewAfterAnswer,
  isLongReviewDue,
  isLongReviewEnabled,
  appendLongReviewMetric,
  settleSpellingGate,
} from "@/core";
import type { ProgressSnapshot, WordProgress } from "@/core/types";
import {
  advanceQuizIndex,
  finishQuizSession,
  getCurrentQueueEntry,
  getQuizSession,
  getQueueProgress,
  getWordInSession,
  isSessionGroupFullyConfirmed,
  noteSessionCorrect,
  noteSessionWrong,
  quizSessionRevision,
  consumeStarPassAfterCorrect,
  enqueueIdempotentRetest,
  requeueWordById,
  recordAnswerStats,
  undoPromoStat,
} from "@/state/quizSession";
import {
  canQuizUndo,
  clearQuizUndoStack,
  pushQuizUndoFrame,
  popQuizUndoFrame,
  quizUndoRevision,
} from "@/state/quizUndoStack";
import { updateSettings } from "@/core/settings";
import { flushAppStorage, getStorageIO, initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";
import { appendStudySession } from "@/core/studySessionLog";
import {
  beginStudySessionRecording,
  exportStudyRecorderState,
  finalizeStudySession,
  pauseStudySessionRecording,
  peekStudyAttemptMeta,
  recordStudyAttempt,
  resumeStudySessionRecording,
} from "@/state/studySessionRecorder";
import { countVerifiedMasteredInDeck } from "@/utils/deckMastered";
import type { QuizAnswerPhase } from "@/utils/quizOptionVisual";
import { quizOptionLayoutFromSettings } from "@/utils/quizOptionLayout";
import { buildWordStageFeedbackLine } from "@/utils/quizFeedback";
import {
  createQuizAnswerClock,
  elapsedAnswerMs,
  markBlindSpellingRevealed,
  markRecallOptionsRevealed,
  pauseQuizClock,
  resumeQuizClock,
  startQuizClock,
  type QuizAnswerClock,
} from "@/utils/quizAnswerClock";
import {
  calcFontSize,
  formatSyllablesHtml,
  shouldShowSyllableBreakdown,
} from "@/utils/wordDisplay";
import { displayIpa } from "@/utils/pronunciation";
import { normalizeAutoNextOnCorrectMs } from "@/utils/autoNextOnCorrect";
import {
  blocksDirectOptionPick,
  isQuizJudgmentLocked,
  optionsRevealOnRecallToggle,
} from "@/utils/quizRecallGate";
import { getActiveGroup, clearActiveGroup } from "@/state/activeGroup";
import { discardGroupCheckpoint } from "@/utils/groupCheckpointSync";

const optionsRevealed = ref(false);
const answerPhase = ref<QuizAnswerPhase>("unanswered");
const selectedIndex = ref<number | null>(null);
const hintUsed = ref(false);
/** 音标是否已主动揭开（quiz 页音标默认遮蔽，揭开即计为使用提示） */
const ipaRevealed = ref(false);
/** 盲听：0=遮罩 1=已掀拼写仍可作答 */
const blindHintStep = ref(0);
const wordFaceRevealed = ref(false);
const requeuePending = ref(false);
const stageFeedbackLine = ref("");
let beatToken = 0;
const answerClock = ref<QuizAnswerClock>(createQuizAnswerClock(0));
const options = ref<QuizOptionItem[]>([]);
const fastHighlight = ref(false);
const lastSnapshot = ref<ProgressSnapshot | null>(null);
const lastPromoted = ref(false);
const showDesktopKeyHint = ref(false);
const rhythmSheetOpen = ref(false);
let fastTimer: ReturnType<typeof setTimeout> | null = null;
const autoNextDurationMs = ref(0);
const judgmentSeq = ref(0);
const spellingGateActive = ref(false);

const autoNextMsSetting = computed(() =>
  normalizeAutoNextOnCorrectMs(storageRoot.value?.settings.autoNextOnCorrectMs)
);

const optionLayout = computed(() =>
  quizOptionLayoutFromSettings(storageRoot.value?.settings)
);

const {
  running: autoNextRunning,
  progressVisible: autoNextProgressVisible,
  start: startAutoNext,
  cancel: cancelAutoNext,
  dispose: disposeAutoNext,
} = useFeedbackAutoNext(() => {
  if (answerPhase.value !== "correct") {
    return;
  }
  proceedNextWord();
});

const judgmentLocked = computed(() =>
  isQuizJudgmentLocked(answerPhase.value, fastHighlight.value)
);
const directOptionPickBlocked = computed(() =>
  blocksDirectOptionPick(
    recallBeforeOptions.value,
    optionsRevealed.value,
    judgmentLocked.value
  )
);

/** 是否存在可撤回的历史判定（随 undo 栈变化实时更新） */
const canUndoLastJudgment = computed(() => {
  quizUndoRevision.value;
  return canQuizUndo();
});

/** 答对态"记错了"需要作答前快照；从检查点恢复的反馈卡没有内存快照，应禁用 */
const canSlipCorrect = computed(() => lastSnapshot.value !== null);

/** 读屏器播报：反馈行 + 答错/提示态补出正确释义（视觉区已有，aria-live 兜底） */
const liveAnnouncement = computed(() => {
  const parts: string[] = [];
  if (stageFeedbackLine.value) {
    parts.push(stageFeedbackLine.value);
  }
  if (answerPhase.value === "wrong" || answerPhase.value === "hinted") {
    const correct = options.value.find((o) => o.isCorrect);
    if (correct?.text) {
      parts.push(`正确答案：${correct.text}`);
    }
  }
  return parts.join("。");
});

const {
  loadDistractorIndex,
  shuffleOptions,
  optionStates,
  optionCaptions,
  distractorWords,
} = useQuizOptions({
  options,
  answerPhase,
  selectedIndex,
  fastHighlight,
});

const rhythm = computed(() => {
  quizSessionRevision.value;
  return getQuizSession()?.rhythm ?? "reinforce";
});
const blindListen = computed(() => Boolean(storageRoot.value?.settings.blindListen));

const spellingGateMeaning = computed(() => {
  const w = currentWord.value;
  if (!w) {
    return "";
  }
  return w.examMeaning?.text ?? w.meaning;
});
const recallBeforeOptions = computed(() =>
  Boolean(storageRoot.value?.settings.recallBeforeOptions)
);
const faceHidden = computed(
  () =>
    blindListen.value &&
    !wordFaceRevealed.value &&
    answerPhase.value === "unanswered"
);
/** 进题即展示音节注解；盲听未掀英文时仍隐藏 */
const showSyllableRow = computed(() => {
  if (faceHidden.value) {
    return false;
  }
  const word = currentWord.value;
  return word ? shouldShowSyllableBreakdown(word) : false;
});
/** 进题即展示音标（跟列表「显示音标」同一 settings）；盲听未掀英文时仍隐藏 */
/** quiz 页音标默认遮蔽（与列表「显示音标」设置解耦）：
 *  作答前揭开记为使用提示（不计有效命中），作答后自动完整展示辅助记忆 */
const showFaceIpa = computed(
  () => !faceHidden.value && (answerPhase.value !== "unanswered" || ipaRevealed.value)
);
const ipaMasked = computed(
  () => !faceHidden.value && answerPhase.value === "unanswered" && !ipaRevealed.value
);

function onRevealIpa() {
  if (answerPhase.value !== "unanswered" || ipaRevealed.value) {
    return;
  }
  hintUsed.value = true;
  ipaRevealed.value = true;
}
const mnemonicVisible = computed(() => answerPhase.value !== "unanswered");
const giveUpButtonLabel = computed(() =>
  blindListen.value && blindHintStep.value === 1
    ? "还是不认识 · 看释义"
    : "不认识 · 看答案"
);

const queueEntry = computed(() => {
  quizSessionRevision.value;
  return getCurrentQueueEntry();
});

const currentWord = computed(() => {
  const entry = queueEntry.value;
  if (!entry) {
    return null;
  }
  return getWordInSession(entry.wordId) ?? null;
});

const isStarWord = computed(() => {
  const entry = queueEntry.value;
  if ((entry?.starPassesRemaining ?? 0) > 1) {
    return true;
  }
  const wordId = currentWord.value?.id;
  if (!wordId) return false;
  return Boolean(getProgressEntry(storageRoot.value?.progress ?? [], wordId)?.isStarred);
});

/** 分母锁定：重点词/错题复测动态插入队列时，界面进度保持稳定；溢出部分以 +N 形式提示重测 */
const debtCompleteVisible = ref(false);
const { stepLabel, railPercent } = useQuizSessionHeaderProgress();

const wordFontSize = computed(() =>
  currentWord.value ? calcFontSize(currentWord.value.word.length, 34) : "34px"
);

const syllableNodes = computed(() =>
  currentWord.value ? formatSyllablesHtml(currentWord.value) : ""
);

const mnemonicText = computed(() =>
  (currentWord.value?.mnemonic || currentWord.value?.morphemeHint || "").trim()
);

/** 反馈卡第二拍：僻义 / 例句仅作答后展示，数据来自词条静态字段 */
const feedbackRareMeanings = computed(() => {
  const list = currentWord.value?.rareMeanings;
  if (!list?.length) {
    return undefined;
  }
  const trimmed = list.map((s) => s.trim()).filter(Boolean);
  return trimmed.length ? trimmed : undefined;
});

const feedbackExample = computed(() => {
  const ex = currentWord.value?.example;
  if (!ex?.en?.trim()) {
    return undefined;
  }
  return { en: ex.en.trim(), zh: (ex.zh ?? "").trim() };
});

/** 公共设置音标体系；关闭「随机口音」时展示与发音均与此一致 */
const { effectiveAccent, startCardAccent } = useQuizAccent();

const currentIpa = computed(() => {
  const word = currentWord.value;
  if (!word) return "";
  return displayIpa(word, effectiveAccent.value);
});

let quizPageReady = false;

async function masteredInDeck(): Promise<number> {
  const sess = getQuizSession();
  if (!sess) {
    return 0;
  }
  const root = initAppStorage();
  const pack = await loadDeck(sess.deckId);
  const deckIds = new Set(pack.words.map((w) => w.id));
  // 战报/里程碑统一使用"验收掌握"口径（不含列表左滑手动标记）
  return countVerifiedMasteredInDeck(root.progress, deckIds);
}

function resetQuestionUi() {
  cancelAutoNext();
  optionsRevealed.value = !recallBeforeOptions.value;
  answerPhase.value = "unanswered";
  selectedIndex.value = null;
  hintUsed.value = false;
  ipaRevealed.value = false;
  blindHintStep.value = 0;
  wordFaceRevealed.value = !blindListen.value;
  requeuePending.value = false;
  fastHighlight.value = false;
  lastSnapshot.value = null;
  lastPromoted.value = false;
  spellingGateActive.value = false;
  stageFeedbackLine.value = "";
  beatToken += 1;
  answerClock.value = createQuizAnswerClock(beatToken);
  if (!blindListen.value) {
    startQuizClock(answerClock.value, Date.now());
  }
  if (fastTimer) {
    clearTimeout(fastTimer);
    fastTimer = null;
  }
}

function setupBeat1() {
  const word = currentWord.value;
  if (!word) {
    void goToSummary();
    return;
  }
  resetQuestionUi();
  startCardAccent(word.id);
  options.value = shuffleOptions(word);
  void replayAudio();
}

const { replayAudio, onReplayTap, onSlowRead, onWordFaceTap } = useQuizAudio({
  currentWord,
  answerPhase,
  blindListen,
  answerClock,
  effectiveAccent,
  autoNextRunning,
  cancelAutoNext,
});

function revealRecallOptions() {
  if (answerPhase.value !== "unanswered" || optionsRevealed.value) {
    return;
  }
  optionsRevealed.value = true;
  markRecallOptionsRevealed(answerClock.value, Date.now());
}

function revealBlindSpellingHint() {
  hintUsed.value = true;
  blindHintStep.value = 1;
  wordFaceRevealed.value = true;
  markBlindSpellingRevealed(answerClock.value, Date.now());
  void replayAudio();
}

function applyBlindListenForCurrentQuestion(blindOn: boolean) {
  if (answerPhase.value !== "unanswered") {
    return;
  }
  blindHintStep.value = 0;
  wordFaceRevealed.value = !blindOn;
  if (blindOn) {
    void replayAudio();
  }
}

function onToggleBlindListen() {
  const root = initAppStorage();
  const nextVal = !Boolean(root.settings.blindListen);
  const next = updateSettings(root, { blindListen: nextVal }, Date.now());
  saveAppStorageRoot(next);
  applyBlindListenForCurrentQuestion(nextVal);
}

const { packWordsForCheckpoint, syncQuizCheckpoint, bootstrapQuizCheckpointUi } =
  useQuizCheckpoint({
    answerPhase,
    selectedIndex,
    hintUsed,
    optionsRevealed,
    wordFaceRevealed,
    blindHintStep,
    stageFeedbackLine,
    judgmentSeq,
    options,
    answerClock,
    recallBeforeOptions,
    blindListen,
    currentWord,
  });

function onClose() {
  cancelAutoNext();
  cancelInFlightWordAudio();
  uni.showActionSheet({
    itemList: ["稍后继续", "结束本组"],
    success: (res) => {
      if (res.tapIndex === 0) {
        // 稍后继续：保留检查点与进行中的组，回首页可续刷
        syncQuizCheckpoint(
          answerPhase.value === "unanswered" ? "quiz" : "quiz-feedback"
        );
        clearQuizUndoStack();
        uni.navigateBack({
          fail: () => uni.reLaunch({ url: "/pages/index/index" }),
        });
        return;
      }
      // 结束本组：丢弃未完成检查点与活动组，已逐题提交的进度保留
      discardGroupCheckpoint(getStorageIO());
      clearActiveGroup();
      clearQuizUndoStack();
      uni.reLaunch({ url: "/pages/index/index" });
    },
    fail: () => {
      /* cancelled */
    },
  });
}

function starredCorrectCount(entry: NonNullable<ReturnType<typeof getCurrentQueueEntry>>): number {
  return entry.starPassesRemaining <= 1 ? 1 : 0;
}

function persistProgress(
  wordId: string,
  mutate: (cur: WordProgress | null) => WordProgress
) {
  const now = Date.now();
  let root = initAppStorage();
  root = applyProgressChange(root, wordId, mutate, now);
  saveAppStorageRoot(root);
}

function revealFeedbackUi(phase: QuizAnswerPhase, selIdx: number | null) {
  wordFaceRevealed.value = true;
  answerPhase.value = phase;
  selectedIndex.value = selIdx;
  /** 作答反馈只补一遍常速 Kokoro，避免再跑双读第二遍落到系统 TTS */
  void replayAudio({ single: true });
}

function applyJudgement(
  isCorrect: boolean,
  wrongText: string | null,
  opts?: { hardResetOnMiss?: boolean }
) {
  const entry = queueEntry.value;
  const word = currentWord.value;
  if (!entry || !word || judgmentLocked.value) {
    return;
  }

  const root = initAppStorage();
  const before = getProgressEntry(root.progress, word.id) ?? null;
  const undoFrame = buildQuizUndoFrame({
    judgedWordId: word.id,
    progressBefore: before ? makeProgressSnapshot(before) : null,
    hadSparseProgress: before === null,
  });
  const studyBefore = peekStudyAttemptMeta(word.id);
  const snapshotBase: WordProgress =
    before ??
    ({
      wordId: word.id,
      pool: 3,
      validHits: 0,
      lastValidHitAt: 0,
      isStarred: false,
      isMasteredManual: false,
      reviewCount: 0,
      updatedAt: 0,
      deviceId: root.deviceId,
    } as WordProgress);
  lastSnapshot.value = makeProgressSnapshot(snapshotBase);

  const now = Date.now();
  const elapsedMs = elapsedAnswerMs(answerClock.value, now, {
    recallBeforeOptions: recallBeforeOptions.value,
    blindListen: blindListen.value,
  });
  const isStarred = before?.isStarred ?? false;
  const { result, progress: judged } = judgeAnswer({
    word,
    progress: before,
    isCorrect,
    elapsedMs,
    usedIpaHint: hintUsed.value,
    hardResetOnMiss: Boolean(opts?.hardResetOnMiss),
    isRetest: entry.isRetest,
    isStarred,
    starredCorrectCountInSession: starredCorrectCount(entry),
    now,
    deviceId: root.deviceId,
  });
  const experimentOn = isLongReviewEnabled(root.settings);
  const wasDue =
    experimentOn && before != null && isLongReviewDue(before, now);
  const progress = applyLongReviewAfterAnswer(judged, {
    experimentEnabled: experimentOn,
    isCorrect,
    isRetest: entry.isRetest,
    usedIpaHint: hintUsed.value,
    isFastValid: result.isFastValid,
    now,
  });
  if (experimentOn && wasDue && !entry.isRetest) {
    appendLongReviewMetric(getStorageIO(), {
      at: now,
      wordId: word.id,
      kind: isCorrect && result.isFastValid && !hintUsed.value ? "due_pass" : "due_fail",
      stage: before?.longReviewStage ?? 1,
      elapsedMs,
    });
  }

  const scheduledRequeue = result.requeueInSession;
  stageFeedbackLine.value = buildWordStageFeedbackLine({
    result,
    isRetest: entry.isRetest,
    usedHint: hintUsed.value,
    isGiveUp: Boolean(opts?.hardResetOnMiss),
    requeueScheduled: scheduledRequeue,
    isStarred,
  });

  persistProgress(word.id, () => progress);
  recordStudyAttempt(word.id, isCorrect);
  if (undoFrame) {
    undoFrame.study.touchedFirstOutcome =
      studyBefore.firstOutcomeBefore === undefined;
    pushQuizUndoFrame(undoFrame);
  }
  if (isCorrect) {
    noteSessionCorrect(word.id);
  } else if (!entry.isRetest) {
    noteSessionWrong(word.id, true);
  }
  // 仅把"本轮新迁移到 1/2 巩固态"的词计入 consolidate：
  // 提示作答/冷却拦截/作答前已是 1/2（如提示重测）不产生新的巩固增量
  const wasConsolidating = before?.pool === 2 && before?.validHits === 1;
  const countsAsNewConsolidate =
    !hintUsed.value &&
    !wasConsolidating &&
    result.newValidHits === 1 &&
    result.newPool === 2;
  recordAnswerStats(
    word.id,
    result.promotedToPool1 && !result.justGraduated,
    result.newValidHits,
    result.newPool,
    countsAsNewConsolidate
  );
  lastPromoted.value = result.promotedToPool1 && !result.justGraduated;
  requeuePending.value = result.requeueInSession;

  if (result.requeueInSession) {
    if (isCorrect && isStarred) {
      consumeStarPassAfterCorrect(word.id);
    }
    enqueueIdempotentRetest(word.id);
  }

  judgmentSeq.value += 1;
  syncQuizCheckpoint("quiz-feedback");

  if (isCorrect) {
    const entry = queueEntry.value;
    if (result.justGraduated && entry && !entry.isRetest) {
      cancelAutoNext();
      spellingGateActive.value = true;
      wordFaceRevealed.value = true;
      const idx =
        selectedIndex.value ?? options.value.findIndex((o) => o.isCorrect);
      revealFeedbackUi("correct", idx >= 0 ? idx : null);
      return;
    }
    handleCorrectFlow();
  } else {
    handleWrongFlow(wrongText);
  }
}

function onSpellingGatePlayOnce() {
  void replayAudio({ single: true });
}

function finishSpellingGate(outcome: "pass" | "skip") {
  const word = currentWord.value;
  if (!word) {
    return;
  }
  const now = Date.now();
  persistProgress(word.id, (cur) => {
    const base =
      cur ??
      ({
        wordId: word.id,
        pool: 2,
        validHits: 2,
        lastValidHitAt: now,
        isStarred: false,
        isMasteredManual: false,
        reviewCount: 0,
        updatedAt: now,
        deviceId: initAppStorage().deviceId,
      } as WordProgress);
    return settleSpellingGate(base, outcome, now);
  });
  if (outcome === "pass") {
    recordAnswerStats(word.id, true, 2, 1, false);
    lastPromoted.value = true;
  }
  spellingGateActive.value = false;
  syncQuizCheckpoint("quiz");
  proceedNextWord();
}

function onSpellingGatePass() {
  finishSpellingGate("pass");
}

function onSpellingGateSkip() {
  finishSpellingGate("skip");
}

function handleCorrectFlow() {
  if (rhythm.value === "fast") {
    selectedIndex.value = options.value.findIndex((o) => o.isCorrect);
    fastHighlight.value = true;
    const token = beatToken;
    fastTimer = setTimeout(() => {
      if (token !== beatToken) {
        return;
      }
      fastHighlight.value = false;
      if (advanceQuizIndex()) {
        void goToSummary();
      } else {
        setupBeat1();
      }
    }, 340);
    return;
  }

  const idx = selectedIndex.value ?? options.value.findIndex((o) => o.isCorrect);
  revealFeedbackUi("correct", idx >= 0 ? idx : null);
  void nextTick(() => scheduleAutoNextAfterCorrect());
}

function scheduleAutoNextAfterCorrect() {
  if (rhythm.value === "fast") {
    return;
  }
  if (answerPhase.value !== "correct") {
    return;
  }
  const ms = autoNextMsSetting.value;
  if (ms <= 0) {
    return;
  }
  autoNextDurationMs.value = ms;
  startAutoNext(ms);
}

function handleWrongFlow(wrongText: string | null) {
  const isGiveUp = wrongText == null;
  const phase: QuizAnswerPhase = isGiveUp ? "hinted" : "wrong";
  const selIdx = isGiveUp ? null : selectedIndex.value;
  revealFeedbackUi(phase, selIdx);
}

function onOptionTap(opt: QuizOptionItem, index: number) {
  if (directOptionPickBlocked.value) {
    return;
  }
  selectedIndex.value = index;
  applyJudgement(opt.isCorrect, opt.isCorrect ? null : opt.text, undefined);
}

function onOptionIndexTap(index: number) {
  const opt = options.value[index];
  if (opt) {
    onOptionTap(opt, index);
  }
}

function onFuzzy() {
  if (judgmentLocked.value) {
    return;
  }
  revealRecallOptions();
  selectedIndex.value = null;
  applyJudgement(false, "有点模糊", undefined);
}

function onGiveUp() {
  if (judgmentLocked.value) {
    return;
  }
  if (blindListen.value && blindHintStep.value === 0) {
    revealBlindSpellingHint();
    return;
  }
  revealRecallOptions();
  selectedIndex.value = null;
  applyJudgement(false, null, { hardResetOnMiss: true });
}

function hardResetWordToTail(
  wordId: string,
  requeueCurrentEntry?: NonNullable<ReturnType<typeof getCurrentQueueEntry>> | null
) {
  const root = initAppStorage();
  const before = getProgressEntry(root.progress, wordId) ?? null;
  const isStarred = before?.isStarred ?? false;
  const fresh = resetProgressToFresh({
    wordId,
    progress: before,
    isStarred,
    now: Date.now(),
    deviceId: root.deviceId,
  });
  persistProgress(wordId, () => fresh);
  if (lastPromoted.value) {
    undoPromoStat();
    lastPromoted.value = false;
  }
  enqueueIdempotentRetest(wordId);
}

/** 答题后副按钮：命中态走「记错了」（回退本次判定、队尾重测）；答错/看提示态走「还不稳」（清零重学） */
function onAnswerSecondary() {
  if (answerPhase.value === "correct") {
    onSlipCorrect();
    return;
  }
  onUnstableFromCorrect();
}

function onUnstableFromCorrect() {
  if (answerPhase.value === "unanswered") {
    return;
  }
  cancelAutoNext();
  const word = currentWord.value;
  if (!word) {
    return;
  }
  const added = enqueueIdempotentRetest(word.id);
  uni.showToast({
    title: added ? "已安排复测" : "已在复测队列",
    icon: "none",
    duration: 1600,
  });
  proceedNextWord();
}

function rollbackLastAnswerProgress() {
  const entry = queueEntry.value;
  const word = currentWord.value;
  const snap = lastSnapshot.value;
  if (!entry || !word || !snap) {
    return false;
  }
  const root = initAppStorage();
  const current = getProgressEntry(root.progress, word.id);
  if (current) {
    const rolled = applyForgotRollback(current, snap);
    persistProgress(word.id, () => rolled);
  }
  if (lastPromoted.value) {
    undoPromoStat();
  }
  enqueueIdempotentRetest(word.id);
  return true;
}

function onSlipCorrect() {
  if (answerPhase.value !== "correct") {
    return;
  }
  cancelAutoNext();
  const rolledBack = rollbackLastAnswerProgress();
  if (!rolledBack) {
    // 恢复自检查点的反馈卡缺少作答前快照：不能安全回滚，留在本题而非静默跳题
    uni.showToast({ title: "恢复的答题态不支持「记错了」", icon: "none", duration: 1800 });
    return;
  }
  proceedNextWord();
}

function onNextWordTap() {
  if (answerPhase.value === "unanswered" && !fastHighlight.value) {
    return;
  }
  if (fastHighlight.value) {
    return;
  }
  cancelAutoNext();
  proceedNextWord();
}

function onNextWord() {
  onNextWordTap();
}

function onUndoLastJudgment() {
  if (!canQuizUndo()) {
    return;
  }
  cancelAutoNext();
  if (fastTimer) {
    clearTimeout(fastTimer);
    fastTimer = null;
    fastHighlight.value = false;
  }
  const frame = popQuizUndoFrame();
  if (!frame) {
    return;
  }
  restoreQuizJudgmentUndo(frame);
  cancelInFlightWordAudio();
  resetQuestionUi();
  const restoredWord = getWordInSession(frame.judgedWordId);
  if (restoredWord) {
    options.value = shuffleOptions(restoredWord);
    startCardAccent(restoredWord.id);
  }
  replayAudio();
}

function proceedNextWord() {
  cancelInFlightWordAudio();
  const word = currentWord.value;
  if (advanceQuizIndex()) {
    const sess = getQuizSession();
    if (sess?.flowKind === "debt") {
      cancelInFlightWordAudio();
      clearQuizUndoStack();
      flushAppStorage();
      const flowSession = finalizeStudySession();
      if (flowSession) {
        appendStudySession(getStorageIO(), flowSession);
      }
      discardGroupCheckpoint(getStorageIO());
      debtCompleteVisible.value = true;
      return;
    }
    void goToSummary(word ?? undefined);
    return;
  }
  syncQuizCheckpoint("quiz");
  setupBeat1();
}

async function onDebtContinueFree() {
  debtCompleteVisible.value = false;
  const root = initAppStorage();
  const sess = getQuizSession();
  const deckId = sess?.deckId ?? root.settings.deckId;
  const pack = await loadDeck(deckId);
  packWordsForCheckpoint.value = pack.words;
  const mastered = await masteredInDeck();
  const ids = startFreeBrushFromDebt({
    root,
    words: pack.words,
    deckTotal: pack.words.length,
    masteredBefore: mastered,
    now: Date.now(),
  });
  if (ids.length === 0) {
    uni.showToast({ title: "暂无可刷词", icon: "none" });
    onDebtGoHome();
    return;
  }
  beginStudySessionRecording(ids);
  clearQuizUndoStack();
  resetQuestionUi();
  setupBeat1();
}

function onDebtGoHome() {
  debtCompleteVisible.value = false;
  discardGroupCheckpoint(getStorageIO());
  clearActiveGroup();
  clearQuizUndoStack();
  finishQuizSession(0);
  uni.reLaunch({ url: "/pages/index/index" });
}

async function goToSummary(lastAnswered?: NonNullable<typeof currentWord.value>) {
  if (!isSessionGroupFullyConfirmed()) {
    return;
  }
  cancelInFlightWordAudio();
  clearQuizUndoStack();
  // 结算页（含 WebDAV 自动同步）会从磁盘读 root，先落盘节流中的进度
  flushAppStorage();
  const mastered = await masteredInDeck();
  const flowSession = finalizeStudySession();
  if (flowSession) {
    appendStudySession(getStorageIO(), flowSession);
  }
  finishQuizSession(
    mastered,
    lastAnswered ? { wordId: lastAnswered.id, word: lastAnswered.word } : undefined,
    getActiveGroup()?.practiceScope
  );
  discardGroupCheckpoint(getStorageIO());
  uni.redirectTo({ url: "/pages/summary/summary" });
}

watch(answerPhase, (phase) => {
  if (phase !== "correct") {
    cancelAutoNext();
  }
});

watch(recallBeforeOptions, (on) => {
  const reveal = optionsRevealOnRecallToggle(on, answerPhase.value);
  if (reveal === true) {
    optionsRevealed.value = true;
  } else if (reveal === false && on) {
    optionsRevealed.value = false;
  }
});

watch(blindListen, (on, prev) => {
  if (on !== prev) {
    applyBlindListenForCurrentQuestion(on);
  }
});

watch(rhythmSheetOpen, (open) => {
  const now = Date.now();
  if (open) {
    pauseQuizClock(answerClock.value, now);
    cancelAutoNext();
  } else {
    resumeQuizClock(answerClock.value, now);
  }
});

onHide(() => {
  pauseQuizClock(answerClock.value, Date.now());
  pauseStudySessionRecording();
  cancelAutoNext();
});

onShow(() => {
  resumeQuizClock(answerClock.value, Date.now());
  resumeStudySessionRecording();
});

const { detectDesktopKeyHints } = useQuizKeyboard({
  rhythmSheetOpen,
  currentWord,
  answerPhase,
  recallBeforeOptions,
  optionsRevealed,
  directOptionPickBlocked,
  ipaMasked,
  showDesktopKeyHint,
  revealRecallOptions,
  onOptionIndexTap,
  replayAudio,
  onNextWord,
  canUndo: canQuizUndo,
  onUndoLastJudgment,
  onSlipCorrect,
  onRevealIpa,
});

onShow(() => {
  if (debtCompleteVisible.value) {
    return;
  }
  const sess = getQuizSession();
  if (!sess || (!getCurrentQueueEntry() && sess.flowKind !== "debt")) {
    uni.reLaunch({ url: "/pages/list/list" });
    return;
  }
  if (!getCurrentQueueEntry()) {
    return;
  }
  if (!quizPageReady) {
    if (!exportStudyRecorderState()) {
      beginStudySessionRecording(sess.groupWordIds);
    }
    void bootstrapQuizPage();
    quizPageReady = true;
  }
});

onHide(() => {
  rhythmSheetOpen.value = false;
  if (getQuizSession() && getActiveGroup() && packWordsForCheckpoint.value.length) {
    syncQuizCheckpoint(
      answerPhase.value === "unanswered" ? "quiz" : "quiz-feedback"
    );
  }
});

onUnload(() => {
  quizPageReady = false;
  clearQuizUndoStack();
  disposeAutoNext();
});

// 系统返回键：先关节奏弹层；否则与顶栏 ✕ 一致走"稍后继续/结束本组"确认，
// 避免答题中系统返回绕过检查点清理直接退页
onBackPress(() => {
  if (rhythmSheetOpen.value) {
    rhythmSheetOpen.value = false;
    return true;
  }
  onClose();
  return true;
});

/** 词库/检查点恢复失败时展示兜底，避免整页空白 */
const pageError = ref(false);

/** 首次进入页面的统一引导：恢复检查点 UI，未作答则开新一题 */
async function bootstrapQuizPage() {
  pageError.value = false;
  try {
    await bootstrapQuizCheckpointUi();
    if (answerPhase.value === "unanswered") {
      setupBeat1();
      return;
    }
    const word = currentWord.value;
    if (word) {
      if (options.value.length === 0) {
        options.value = shuffleOptions(word);
      }
      startCardAccent(word.id);
    }
  } catch (err) {
    console.error("[quiz] bootstrap failed", err);
    pageError.value = true;
  }
}

function retryQuizBootstrap() {
  void bootstrapQuizPage();
}

function goBackToList() {
  uni.reLaunch({ url: "/pages/list/list" });
}

onMounted(() => {
  detectDesktopKeyHints();
  const sess = getQuizSession();
  if (!sess || !getCurrentQueueEntry()) {
    uni.reLaunch({ url: "/pages/list/list" });
    return;
  }
  if (!quizPageReady) {
    if (!exportStudyRecorderState()) {
      beginStudySessionRecording(sess.groupWordIds);
    }
    void bootstrapQuizPage();
    quizPageReady = true;
  }
  void loadDistractorIndex();
  void loadDeck(sess.deckId).then((pack) => {
    packWordsForCheckpoint.value = pack.words;
  });
});

onUnmounted(() => {
  stop();
  disposeAutoNext();
  if (fastTimer) {
    clearTimeout(fastTimer);
  }
});
</script>

<style scoped>
.screen-quiz {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--bg);
  scrollbar-width: none;
}

.quiz-fallback {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 32px 28px;
  text-align: center;
  background: var(--bg);
}

.quiz-fallback-title {
  font-size: 17px;
  font-weight: 800;
  color: var(--ink);
}

.quiz-fallback-sub {
  font-size: 13px;
  color: var(--ink-3);
  line-height: 1.6;
}

.quiz-fallback-btn {
  width: 200px;
  height: 44px;
  margin: 8px 0 0;
  border-radius: 12px;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 15px;
  font-weight: 700;
  line-height: 44px;
}

.quiz-fallback-btn::after {
  border: none;
}

.quiz-fallback-ghost {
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

.quiz-fallback-ghost::after {
  border: none;
}

.quiz-body {
  flex: 1 1 0;
  min-height: 0;
  padding: 14px 16px 10px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow: hidden;
}

.quiz-options {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.options-frame {
  flex: 1 1 0;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
}

.options-frame.is-locked {
  pointer-events: none;
}
</style>

<template>
  <DeviceShell>
    <view v-if="currentWord" class="screen-quiz">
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
          :layout="optionLayout"
          :word="currentWord.word"
          :ipa="currentIpa"
          :accent="effectiveAccent"
          :word-font-size="wordFontSize"
          :syllable-nodes="syllableNodes"
          :show-syllable="showSyllableRow"
          :show-ipa="showFaceIpa"
          :face-hidden="faceHidden"
          :is-star="isStarWord"
          :requeue-pending="requeuePending"
          :mnemonic-visible="mnemonicVisible"
          :mnemonic-text="mnemonicText"
          @replay="onWordFaceTap"
        />

        <view class="quiz-options">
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
                :class="{ 'is-locked': optionsLocked }"
              >
                <OptionListView
                  v-if="optionLayout === 'list'"
                  :options="options"
                  :states="optionStates"
                  :distractor-words="distractorWords"
                  :letters="OPTION_LETTERS"
                  :show-desktop-key-hint="showDesktopKeyHint"
                  @pick="onOptionIndexTap"
                />
                <OptionGridView
                  v-else
                  :options="options"
                  :states="optionStates"
                  :letters="OPTION_LETTERS"
                  :show-desktop-key-hint="showDesktopKeyHint"
                  @pick="onOptionIndexTap"
                />
              </view>
            </QuizRecallOptionGate>
          </FeedbackAutoNextFrame>
        </view>
      </view>

      <QuizActionBar
        :answer-phase="answerPhase"
        :give-up-label="giveUpButtonLabel"
        :blind-hint-only="blindListen && blindHintStep === 0"
        @fuzzy="onFuzzy"
        @give-up="onGiveUp"
        @unstable="onUnstableFromCorrect"
        @next="onNextWordTap"
      />
    </view>
  </DeviceShell>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { onShow, onUnload } from "@dcloudio/uni-app";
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
import { useFeedbackAutoNext } from "@/composables/useFeedbackAutoNext";
import {
  buildQuizUndoFrame,
  restoreQuizJudgmentUndo,
} from "@/composables/useQuizJudgmentUndo";
import {
  cancelInFlightWordAudio,
  playWordNonBlocking,
} from "@/composables/useNonBlockingWordAudio";
import { stop } from "@/adapters/audio";
import { loadDeck } from "@/adapters/deck/loadDeck";
import {
  applyForgotRollback,
  applyProgressChange,
  getProgressEntry,
  judgeAnswer,
  makeProgressSnapshot,
  resetProgressToFresh,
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
  requeueWord,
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
import { getStorageIO, initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";
import { appendStudySession } from "@/core/studySessionLog";
import {
  beginStudySessionRecording,
  finalizeStudySession,
  peekStudyAttemptMeta,
  recordStudyAttempt,
} from "@/state/studySessionRecorder";
import { countMasteredInDeck } from "@/utils/deckMastered";
import {
  type QuizAnswerPhase,
  resolveOptionVisual,
} from "@/utils/quizOptionVisual";
import {
  buildMeaningToWordIndex,
  lookupDistractorWord,
  OPTION_LETTERS,
  quizOptionLayoutFromSettings,
  resolveOptionDisplayState,
  type OptionDisplayState,
} from "@/utils/quizOptionLayout";
import {
  calcFontSize,
  formatSyllablesHtml,
  shouldShowSyllableBreakdown,
  splitPosAndMeaning,
} from "@/utils/wordDisplay";
import { displayIpa, phoneticSystemFromSettings } from "@/utils/pronunciation";
import {
  isRandomAccentEnabled,
  resolveCardAccent,
  type AccentLock,
} from "@/utils/accentMode";
import type { PhoneticSystem } from "@/utils/pronunciation";
import { normalizeAutoNextOnCorrectMs } from "@/utils/autoNextOnCorrect";

const optionsRevealed = ref(false);
const answerPhase = ref<QuizAnswerPhase>("unanswered");
const selectedIndex = ref<number | null>(null);
const hintUsed = ref(false);
/** 盲听：0=遮罩 1=已掀拼写仍可作答 */
const blindHintStep = ref(0);
const wordFaceRevealed = ref(false);
const requeuePending = ref(false);
const startTs = ref(0);
const options = ref<QuizOptionItem[]>([]);
const distractorIndex = ref<Map<string, string>>(new Map());
const fastHighlight = ref(false);
const lastSnapshot = ref<ProgressSnapshot | null>(null);
const lastPromoted = ref(false);
const showDesktopKeyHint = ref(false);
const rhythmSheetOpen = ref(false);
let fastTimer: ReturnType<typeof setTimeout> | null = null;
const autoNextDurationMs = ref(0);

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

const optionsLocked = computed(
  () =>
    answerPhase.value !== "unanswered" ||
    fastHighlight.value ||
    !optionsRevealed.value
);

function optionRole(index: number) {
  if (fastHighlight.value) {
    return options.value[index]?.isCorrect ? ("picked-correct" as const) : ("muted" as const);
  }
  return resolveOptionVisual(index, answerPhase.value, selectedIndex.value, options.value);
}

const optionStates = computed<OptionDisplayState[]>(() =>
  options.value.map((_, i) => resolveOptionDisplayState(optionRole(i)))
);

const distractorWords = computed<string[]>(() =>
  options.value.map((opt) =>
    opt.isCorrect ? "" : lookupDistractorWord(opt.text, distractorIndex.value)
  )
);

const rhythm = computed(() => {
  quizSessionRevision.value;
  return getQuizSession()?.rhythm ?? "reinforce";
});
const blindListen = computed(() => Boolean(storageRoot.value?.settings.blindListen));
const recallBeforeOptions = computed(() =>
  Boolean(storageRoot.value?.settings.recallBeforeOptions)
);
const faceHidden = computed(
  () =>
    blindListen.value &&
    !wordFaceRevealed.value &&
    answerPhase.value === "unanswered"
);
const globalShowIpa = computed(() => storageRoot.value?.settings.showIpa ?? true);
/** 进题即展示音节注解；盲听未掀英文时仍隐藏 */
const showSyllableRow = computed(() => {
  if (faceHidden.value) {
    return false;
  }
  const word = currentWord.value;
  return word ? shouldShowSyllableBreakdown(word) : false;
});
/** 进题即展示音标（跟列表「显示音标」同一 settings）；盲听未掀英文时仍隐藏 */
const showFaceIpa = computed(() => !faceHidden.value && globalShowIpa.value);
const mnemonicVisible = computed(() => answerPhase.value !== "unanswered");
const giveUpButtonLabel = computed(() =>
  blindListen.value && blindHintStep.value === 1
    ? "还是不认识 · 看释义"
    : "不认识 / 看提示"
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

/** 分母锁定：重点词/错题复测动态插入队列时，界面进度保持稳定 */
const stepLabel = computed(() => {
  quizSessionRevision.value;
  const { current, total } = getQueueProgress();
  if (!queueEntry.value || total === 0) {
    return "";
  }
  return `${current} / ${total}`;
});

const railPercent = computed(() => {
  quizSessionRevision.value;
  const { current, total } = getQueueProgress();
  if (total === 0) {
    return 0;
  }
  return (current / total) * 100;
});

const wordFontSize = computed(() =>
  currentWord.value ? calcFontSize(currentWord.value.word.length, 34) : "34px"
);

const syllableNodes = computed(() =>
  currentWord.value ? formatSyllablesHtml(currentWord.value) : ""
);

const mnemonicText = computed(() =>
  (currentWord.value?.mnemonic || currentWord.value?.morphemeHint || "").trim()
);

/** 公共设置音标体系；关闭「随机口音」时展示与发音均与此一致 */
const baseAccent = computed(() =>
  phoneticSystemFromSettings(storageRoot.value?.settings)
);
const randomAccentEnabled = computed(() =>
  isRandomAccentEnabled(storageRoot.value?.settings)
);
const accentLock = ref<AccentLock | null>(null);
const activeCardKey = ref("");
let cardAccentSeq = 0;

function ensureCardAccentLock(): void {
  if (!activeCardKey.value) return;
  const decision = resolveCardAccent({
    baseAccent: baseAccent.value,
    randomAccent: randomAccentEnabled.value,
    cardKey: activeCardKey.value,
    locked: accentLock.value,
  });
  accentLock.value = decision.lock;
}

/** 每进入一张新卡片：生成新 key，并重新锁定本卡口音 */
function startCardAccent(wordId: string): void {
  cardAccentSeq += 1;
  activeCardKey.value = `${wordId}#${cardAccentSeq}`;
  accentLock.value = null;
  ensureCardAccentLock();
}

const effectiveAccent = computed<PhoneticSystem>(() => {
  if (!randomAccentEnabled.value) {
    return baseAccent.value;
  }
  if (accentLock.value && accentLock.value.cardKey === activeCardKey.value) {
    return accentLock.value.accent;
  }
  return baseAccent.value;
});

watch(randomAccentEnabled, (on) => {
  if (on) {
    ensureCardAccentLock();
  } else {
    accentLock.value = null;
  }
});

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
  return countMasteredInDeck(root.progress, deckIds);
}

async function loadDistractorIndex() {
  const sess = getQuizSession();
  if (!sess) return;
  try {
    const pack = await loadDeck(sess.deckId);
    distractorIndex.value = buildMeaningToWordIndex(pack.words);
  } catch {
    distractorIndex.value = new Map();
  }
}

function shuffleOptions(word: NonNullable<typeof currentWord.value>): QuizOptionItem[] {
  const toOption = (raw: string, isCorrect: boolean): QuizOptionItem => {
    const { pos, meaning } = splitPosAndMeaning(raw);
    return { text: raw, pos, meaning, isCorrect };
  };
  const list: QuizOptionItem[] = [
    toOption(word.meaning, true),
    ...word.distractors.map((d) => toOption(d, false)),
  ];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function resetQuestionUi() {
  cancelAutoNext();
  optionsRevealed.value = !recallBeforeOptions.value;
  answerPhase.value = "unanswered";
  selectedIndex.value = null;
  hintUsed.value = false;
  blindHintStep.value = 0;
  wordFaceRevealed.value = !blindListen.value;
  requeuePending.value = false;
  fastHighlight.value = false;
  lastSnapshot.value = null;
  lastPromoted.value = false;
  startTs.value = Date.now();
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

function replayAudio() {
  const word = currentWord.value;
  if (word) {
    playWordNonBlocking(word, { accent: effectiveAccent.value });
  }
}

function revealRecallOptions() {
  if (answerPhase.value !== "unanswered" || optionsRevealed.value) {
    return;
  }
  optionsRevealed.value = true;
}

function onReplayTap() {
  if (answerPhase.value === "correct" && autoNextRunning.value) {
    cancelAutoNext();
  }
  void replayAudio();
}

function onWordFaceTap() {
  if (answerPhase.value === "correct" && autoNextRunning.value) {
    cancelAutoNext();
  }
  void replayAudio();
}

function revealBlindSpellingHint() {
  hintUsed.value = true;
  blindHintStep.value = 1;
  wordFaceRevealed.value = true;
  void replayAudio();
}

function onToggleBlindListen() {
  const root = initAppStorage();
  const nextVal = !Boolean(root.settings.blindListen);
  const next = updateSettings(root, { blindListen: nextVal }, Date.now());
  saveAppStorageRoot(next);
  if (answerPhase.value === "unanswered") {
    blindHintStep.value = 0;
    wordFaceRevealed.value = !nextVal;
    if (nextVal) {
      void replayAudio();
    }
  }
}

function onClose() {
  cancelAutoNext();
  cancelInFlightWordAudio();
  clearQuizUndoStack();
  uni.navigateBack({
    fail: () => uni.redirectTo({ url: "/pages/list/list" }),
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
  void replayAudio();
}

function applyJudgement(
  isCorrect: boolean,
  wrongText: string | null,
  opts?: { hardResetOnMiss?: boolean }
) {
  const entry = queueEntry.value;
  const word = currentWord.value;
  if (!entry || !word || optionsLocked.value) {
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

  const elapsedMs = Date.now() - startTs.value;
  const isStarred = before?.isStarred ?? false;
  const { result, progress } = judgeAnswer({
    word,
    progress: before,
    isCorrect,
    elapsedMs,
    usedIpaHint: hintUsed.value,
    hardResetOnMiss: Boolean(opts?.hardResetOnMiss),
    isRetest: entry.isRetest,
    isStarred,
    starredCorrectCountInSession: starredCorrectCount(entry),
    now: Date.now(),
    deviceId: root.deviceId,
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
  recordAnswerStats(word.id, result.promotedToPool1, result.newValidHits, result.newPool);
  lastPromoted.value = result.promotedToPool1;
  requeuePending.value = result.requeueInSession;

  if (result.requeueInSession) {
    requeueWord(entry);
  }

  if (isCorrect) {
    handleCorrectFlow();
  } else {
    handleWrongFlow(wrongText);
  }
}

function handleCorrectFlow() {
  if (rhythm.value === "fast") {
    selectedIndex.value = options.value.findIndex((o) => o.isCorrect);
    fastHighlight.value = true;
    fastTimer = setTimeout(() => {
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
  if (optionsLocked.value) {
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
  if (optionsLocked.value) {
    return;
  }
  revealRecallOptions();
  selectedIndex.value = null;
  applyJudgement(false, "有点模糊", undefined);
}

function onGiveUp() {
  if (optionsLocked.value) {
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
  if (requeueCurrentEntry) {
    requeueWord(requeueCurrentEntry);
  } else {
    requeueWordById(wordId);
  }
}

function onUnstableFromCorrect() {
  if (answerPhase.value === "unanswered") {
    return;
  }
  cancelAutoNext();
  const entry = queueEntry.value;
  const word = currentWord.value;
  if (!entry || !word) {
    return;
  }
  hardResetWordToTail(word.id, entry);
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
  requeueWord(entry);
  return true;
}

function onSlipCorrect() {
  if (answerPhase.value !== "correct") {
    return;
  }
  cancelAutoNext();
  rollbackLastAnswerProgress();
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
    void goToSummary(word ?? undefined);
    return;
  }
  setupBeat1();
}

async function goToSummary(lastAnswered?: NonNullable<typeof currentWord.value>) {
  if (!isSessionGroupFullyConfirmed()) {
    return;
  }
  cancelInFlightWordAudio();
  clearQuizUndoStack();
  const mastered = await masteredInDeck();
  const flowSession = finalizeStudySession();
  if (flowSession) {
    appendStudySession(getStorageIO(), flowSession);
  }
  finishQuizSession(
    mastered,
    lastAnswered ? { wordId: lastAnswered.id, word: lastAnswered.word } : undefined
  );
  uni.redirectTo({ url: "/pages/summary/summary" });
}

watch(answerPhase, (phase) => {
  if (phase !== "correct") {
    cancelAutoNext();
  }
});

function onKeyDown(e: KeyboardEvent) {
  const sess = getQuizSession();
  if (!sess || !currentWord.value) {
    return;
  }

  if (answerPhase.value === "unanswered" && ["1", "2", "3", "4"].includes(e.key)) {
    revealRecallOptions();
    const idx = parseInt(e.key, 10) - 1;
    onOptionIndexTap(idx);
    return;
  }

  if (e.code === "Space") {
    e.preventDefault();
    if (answerPhase.value !== "unanswered") {
      onNextWord();
    } else {
      void replayAudio();
    }
    return;
  }

  if (e.key === "Enter" && answerPhase.value !== "unanswered") {
    e.preventDefault();
    onNextWord();
    return;
  }

  if (e.key.toLowerCase() === "z") {
    e.preventDefault();
    if (canQuizUndo()) {
      onUndoLastJudgment();
    } else if (answerPhase.value === "correct") {
      onSlipCorrect();
    }
    return;
  }

  if (
    answerPhase.value === "unanswered" &&
    (e.key.toLowerCase() === "r" || e.code === "KeyR")
  ) {
    revealRecallOptions();
  }
}

function detectDesktopKeyHints() {
  // #ifdef H5
  if (typeof window !== "undefined") {
    showDesktopKeyHint.value = window.matchMedia("(min-width: 501px)").matches;
  }
  // #endif
}

onShow(() => {
  const sess = getQuizSession();
  if (!sess || !getCurrentQueueEntry()) {
    uni.redirectTo({ url: "/pages/list/list" });
    return;
  }
  if (!quizPageReady) {
    clearQuizUndoStack();
    beginStudySessionRecording(sess.groupWordIds);
    setupBeat1();
    quizPageReady = true;
  }
});

onUnload(() => {
  quizPageReady = false;
  clearQuizUndoStack();
  disposeAutoNext();
});

onMounted(() => {
  detectDesktopKeyHints();
  const sess = getQuizSession();
  if (!sess || !getCurrentQueueEntry()) {
    uni.redirectTo({ url: "/pages/list/list" });
    return;
  }
  if (!quizPageReady) {
    clearQuizUndoStack();
    beginStudySessionRecording(sess.groupWordIds);
    setupBeat1();
    quizPageReady = true;
  }
  void loadDistractorIndex();
  // #ifdef H5
  window.addEventListener("keydown", onKeyDown);
  // #endif
});

onUnmounted(() => {
  stop();
  disposeAutoNext();
  if (fastTimer) {
    clearTimeout(fastTimer);
  }
  // #ifdef H5
  window.removeEventListener("keydown", onKeyDown);
  // #endif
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

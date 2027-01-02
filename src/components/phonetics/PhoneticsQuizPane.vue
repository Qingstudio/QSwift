<template>
  <view class="quiz-pane">
    <PhoneticsQuizSettingsSheet
      :open="settingsOpen"
      @close="settingsOpen = false"
    />

    <PhoneticsQuizScopeSheet
      :open="scopeOpen"
      :mode="mode"
      :group-id="groupId"
      @close="scopeOpen = false"
      @pick-mode="onPickMode"
      @pick-group="onPickGroup"
    />

    <view class="quiz-toolbar">
      <view class="progress-head">
        <view class="progress-rail">
          <view class="progress-fill" :style="{ width: progressPct + '%' }" />
        </view>
        <text class="progress-count">{{ progressLabel }}</text>
      </view>

      <scroll-view v-if="!inQuizActive" class="mode-strip" scroll-x>
        <button
          type="button"
          class="mode-pill"
          :class="{ active: mode === 'group' }"
          @tap="setMode('group')"
        >
          分组闯关
        </button>
        <button
          type="button"
          class="mode-pill"
          :class="{ active: mode === 'all' }"
          @tap="setMode('all')"
        >
          48音标全量通关
        </button>
      </scroll-view>

      <scroll-view v-if="!inQuizActive && mode === 'group'" class="group-strip" scroll-x>
        <button
          v-for="g in PHONEME_GROUPS"
          :key="g.id"
          type="button"
          class="group-pill"
          :class="{ active: groupId === g.id }"
          @tap="setGroupId(g.id)"
        >
          {{ g.title }}
        </button>
      </scroll-view>
    </view>

    <view v-if="completed" class="quiz-done">
      <text class="done-title">本轮检验完成</text>
      <button type="button" class="btn-restart" @tap="resetSession()">再来一轮</button>
    </view>

    <template v-else-if="currentQuestion">
      <view class="quiz-body">
        <button type="button" class="scope-trigger" @tap="scopeOpen = true">
          <text class="scope-trigger-text">{{ scopeTriggerLabel }}</text>
          <text class="scope-chevron" aria-hidden="true">▾</text>
        </button>

        <view class="quiz-audio-zone">
          <PhoneticsWavePlayer
            :playing="audioPlaying"
            :rate-label="rateLabel"
            @play="replayPrompt"
            @toggle-rate="toggleRate"
          />
        </view>

        <PhoneticsQuizMemoryCard
          :visible="answered"
          :word="memoryExample.word"
          :ipa="memoryExample.ipa"
          :meaning="memoryExample.meaning"
          :playing="memoryWordPlaying"
          @play="onMemoryCardPlay"
        />

        <view class="grid-2x2">
          <button
            v-for="opt in currentQuestion.options"
            :key="opt.id"
            type="button"
            class="opt-btn"
            :class="optionClass(opt.id)"
            @tap="onOptionTap(opt.id)"
          >
            <text
              v-if="answered && opt.id === currentQuestion.target.id"
              class="opt-mark correct"
              aria-hidden="true"
            >✓</text>
            <text
              v-else-if="answered && opt.id === selectedId"
              class="opt-mark wrong"
              aria-hidden="true"
            >✗</text>
            {{ displayIpa(opt, accent) }}
          </button>
        </view>

        <PhoneticsQuizBottomBar
          :answered="answered"
          :counting="autoNextRunning"
          :duration-ms="autoNextDurationMs"
          @skip="onSkip"
          @next="onNext"
        />
      </view>
    </template>

    <view v-else class="quiz-empty">
      <text>暂无题目，请切换模式或先浏览音标表</text>
      <button type="button" class="btn-restart" @tap="resetSession()">刷新队列</button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { playPhoneticsAudio, stop } from "@/adapters/audio";
import PhoneticsQuizBottomBar from "@/components/phonetics/PhoneticsQuizBottomBar.vue";
import PhoneticsQuizMemoryCard from "@/components/phonetics/PhoneticsQuizMemoryCard.vue";
import PhoneticsWavePlayer from "@/components/phonetics/PhoneticsWavePlayer.vue";
import PhoneticsQuizScopeSheet from "@/components/phonetics/PhoneticsQuizScopeSheet.vue";
import PhoneticsQuizSettingsSheet from "@/components/phonetics/PhoneticsQuizSettingsSheet.vue";
import { useFeedbackAutoNext } from "@/composables/useFeedbackAutoNext";
import { usePhonicsQuizSession } from "@/composables/usePhonicsQuizSession";
import { PHONEME_GROUPS } from "@/data/phonicsData";
import type { PhonemeItem } from "@/data/phonicsData";
import type { QuizMode } from "@/core/phonicsQuiz";
import { storageRoot } from "@/state/appStorage";
import {
  normalizePhoneticsAutoNextMs,
  type PhoneticsAutoNextOnCorrectMs,
} from "@/utils/phoneticsAutoNext";
import { quizExamplesFor } from "@/utils/phonemeQuizExamples";
import {
  accentToDataAccent,
  displayIpa,
  exampleIpa,
  phonemeTtsText,
} from "@/utils/phoneticsUi";
import type { PronunciationAccent } from "@/utils/pronunciation";

const props = defineProps<{
  accent: PronunciationAccent;
  active: boolean;
}>();

const emit = defineEmits<{
  quizComplete: [finishedFullDeck: boolean];
}>();

const settingsOpen = ref(false);
const scopeOpen = ref(false);

const {
  mode,
  groupId,
  answered,
  lastCorrect,
  selectedId,
  completed,
  currentQuestion,
  progressLabel,
  progressPct,
  resetSession,
  setMode,
  setGroupId,
  submitAnswer,
  goNext,
} = usePhonicsQuizSession(() => accentToDataAccent(props.accent));

const inQuizActive = computed(
  () => Boolean(currentQuestion.value) && !completed.value
);

const scopeTriggerLabel = computed(() => {
  if (mode.value === "all") {
    return "听音辨标 · 48音标全量通关";
  }
  const group = PHONEME_GROUPS.find((g) => g.id === groupId.value);
  const tail = currentQuestion.value?.target.tag ?? group?.title ?? "分组";
  return `听音辨标 · ${tail}`;
});

const audioPlaying = ref(false);
const memoryWordPlaying = ref(false);
const playbackRate = ref<1 | 0.8>(1);
let playGen = 0;
let examplePlayToken = 0;
let memoryPlayGen = 0;

const autoNextDurationMs = ref(0);

const autoNextSetting = computed((): PhoneticsAutoNextOnCorrectMs =>
  normalizePhoneticsAutoNextMs(storageRoot.value?.settings.phoneticsAutoNextOnCorrectMs)
);

const autoReadExamples = computed(
  () => storageRoot.value?.settings.phoneticsAutoReadExamplesOnCorrect !== false
);

const autoReplayOnWrong = computed(
  () => storageRoot.value?.settings.phoneticsAutoReplayPromptOnWrong === true
);

const {
  running: autoNextRunning,
  start: startAutoNext,
  cancel: cancelAutoNext,
  dispose: disposeAutoNext,
} = useFeedbackAutoNext(() => {
  onNext();
});

const rateLabel = computed(() => (playbackRate.value === 1 ? "1.0x" : "0.8x"));

const exampleRows = computed(() => {
  const t = currentQuestion.value?.target;
  if (!t) return [];
  return quizExamplesFor(t).slice(0, 3);
});

const memoryExample = computed(() => {
  const t = currentQuestion.value?.target;
  if (!t) {
    return { word: "", ipa: "", meaning: "" };
  }
  const ex = t.example;
  return {
    word: ex.word,
    ipa: exampleIpa(t, props.accent),
    meaning: ex.meaning,
  };
});

function openSettings() {
  settingsOpen.value = true;
}

defineExpose({ replayPrompt, openSettings });

function toggleRate() {
  playbackRate.value = playbackRate.value === 1 ? 0.8 : 1;
}

async function playPhonemePrompt(item: PhonemeItem) {
  const gen = ++playGen;
  audioPlaying.value = true;
  try {
    await playPhoneticsAudio("prompt", phonemeTtsText(item), {
      accent: props.accent,
      rate: playbackRate.value,
    });
  } catch (e) {
    console.warn("[quiz] play phoneme", e);
    try {
      await playPhoneticsAudio("word", item.example.word, {
        accent: props.accent,
        rate: playbackRate.value,
      });
    } catch {
      /* ignore */
    }
  }
  if (gen === playGen) audioPlaying.value = false;
}

function replayPrompt() {
  const q = currentQuestion.value;
  if (!q) return;
  stopBeforeQuizAudio();
  void playPhonemePrompt(q.target);
}

function stopBeforeQuizAudio() {
  stop();
  examplePlayToken += 1;
  memoryPlayGen += 1;
  memoryWordPlaying.value = false;
}

async function playOptionPhoneme(id: string) {
  const q = currentQuestion.value;
  if (!q) return;
  const opt = q.options.find((o) => o.id === id);
  if (!opt) return;
  cancelAutoNext();
  stopBeforeQuizAudio();
  try {
    await playPhoneticsAudio("prompt", phonemeTtsText(opt), {
      accent: props.accent,
      rate: playbackRate.value,
    });
  } catch (e) {
    console.warn("[quiz] option phoneme", e);
  }
}

async function playExampleWordsSequential() {
  const rows = exampleRows.value;
  if (!rows.length) return;
  const token = ++examplePlayToken;
  for (const row of rows) {
    if (token !== examplePlayToken) return;
    try {
      await playPhoneticsAudio("word", row.word, {
        accent: props.accent,
        rate: playbackRate.value,
      });
    } catch (e) {
      console.warn("[quiz] example word", e);
    }
  }
}

async function onMemoryCardPlay() {
  if (!answered.value) return;
  cancelAutoNext();
  const word = memoryExample.value.word;
  if (!word) return;
  stopBeforeQuizAudio();
  const gen = ++memoryPlayGen;
  memoryWordPlaying.value = true;
  try {
    await playPhoneticsAudio("word", word, {
      accent: props.accent,
      rate: playbackRate.value,
    });
  } catch (e) {
    console.warn("[quiz] memory example", e);
  }
  if (gen === memoryPlayGen) memoryWordPlaying.value = false;
}

function scheduleAutoNextAfterCorrect() {
  const setting = autoNextSetting.value;
  if (setting <= 0) return;
  autoNextDurationMs.value = setting;
  startAutoNext(setting);
}

function onAnsweredSideEffects() {
  cancelAutoNext();
  examplePlayToken += 1;

  if (lastCorrect.value) {
    if (autoReadExamples.value) {
      void playExampleWordsSequential();
    }
    scheduleAutoNextAfterCorrect();
    return;
  }

  if (autoReplayOnWrong.value) {
    setTimeout(() => replayPrompt(), 220);
  }
}

function optionClass(id: string) {
  if (!answered.value) return {};
  const targetId = currentQuestion.value?.target.id;
  if (id === targetId) return { correct: true };
  if (id === selectedId.value && id !== targetId) return { wrong: true };
  return {};
}

function onOptionTap(id: string) {
  if (answered.value) {
    void playOptionPhoneme(id);
    return;
  }
  submitAnswer(id);
  onAnsweredSideEffects();
}

function onSkip() {
  if (answered.value) return;
  cancelAutoNext();
  examplePlayToken += 1;
  const done = goNext();
  if (done) {
    emit("quizComplete", mode.value === "all");
    return;
  }
  replayPrompt();
}

function onNext() {
  cancelAutoNext();
  examplePlayToken += 1;
  const done = goNext();
  if (done) {
    emit("quizComplete", mode.value === "all");
    return;
  }
  replayPrompt();
}

function onPickMode(next: QuizMode) {
  scopeOpen.value = false;
  setMode(next);
  if (props.active && !completed.value) {
    setTimeout(() => replayPrompt(), 120);
  }
}

function onPickGroup(id: string) {
  scopeOpen.value = false;
  setGroupId(id);
  if (props.active && !completed.value) {
    setTimeout(() => replayPrompt(), 120);
  }
}

watch(
  () => props.active,
  (on) => {
    if (on && queueNeedsBootstrap()) {
      resetSession();
      setTimeout(() => replayPrompt(), 120);
    }
    if (!on) {
      playGen += 1;
      examplePlayToken += 1;
      stop();
      cancelAutoNext();
      audioPlaying.value = false;
      scopeOpen.value = false;
    }
  },
  { immediate: true }
);

function queueNeedsBootstrap() {
  return !currentQuestion.value && !completed.value;
}

watch(
  () => props.accent,
  () => {
    if (props.active && currentQuestion.value && !answered.value) {
      replayPrompt();
    }
  }
);

watch(answered, (isAnswered) => {
  if (!isAnswered) {
    cancelAutoNext();
    memoryWordPlaying.value = false;
  }
});

onBeforeUnmount(() => {
  disposeAutoNext();
});
</script>

<style scoped>
.quiz-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0 16px calc(8px + env(safe-area-inset-bottom));
}

.quiz-toolbar {
  flex-shrink: 0;
  padding-bottom: 8px;
}

.progress-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.progress-rail {
  flex: 1;
  height: 3px;
  background: var(--line-soft, #e5e7eb);
  border-radius: 2px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--accent);
  border-radius: 2px;
  transition: width 0.25s ease;
}

.progress-count {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.mode-strip,
.group-strip {
  white-space: nowrap;
  margin-bottom: 8px;
}

.mode-pill,
.group-pill {
  display: inline-flex;
  margin: 0 6px 0 0;
  padding: 0 12px;
  height: 30px;
  align-items: center;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 11px;
  font-weight: 700;
  color: var(--ink);
}

.mode-pill::after,
.group-pill::after {
  border: none;
}

.mode-pill.active,
.group-pill.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.quiz-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.scope-trigger {
  margin: 0 auto 6px;
  padding: 6px 12px;
  max-width: 100%;
  border: none;
  border-radius: 10px;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.scope-trigger::after {
  border: none;
}

.scope-trigger-text {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scope-chevron {
  font-size: 10px;
  color: var(--ink-2);
  flex-shrink: 0;
}

.quiz-audio-zone {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  padding: 8px 0 16px;
}

.grid-2x2 {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
  width: 100%;
  flex-shrink: 0;
  padding-bottom: 4px;
}

.opt-btn {
  position: relative;
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: var(--radius-md);
  height: 76px;
  font-size: 26px;
  font-weight: 800;
  color: var(--ink);
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
}

.opt-btn::after {
  border: none;
}

.opt-mark {
  position: absolute;
  top: 6px;
  right: 8px;
  font-size: 13px;
  font-weight: 800;
  line-height: 1;
}

.opt-mark.correct {
  color: #16a34a;
}

.opt-mark.wrong {
  color: #dc2626;
}

.opt-btn.correct {
  border-width: 1.5px;
  border-color: #16a34a;
  background: #f0fdf4;
}

.opt-btn.wrong {
  border-width: 1.5px;
  border-color: #dc2626;
  background: #fef2f2;
  color: #991b1b;
}

.quiz-done,
.quiz-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
  font-size: 13px;
  color: var(--ink-2);
}

.done-title {
  font-size: 18px;
  font-weight: 800;
  color: var(--ink);
}

.btn-restart {
  margin: 0;
  padding: 0 20px;
  height: 44px;
  border-radius: var(--radius-md);
  border: 1px solid var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 13px;
  font-weight: 700;
}

.btn-restart::after {
  border: none;
}
</style>
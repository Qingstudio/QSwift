<template>
  <view v-if="open" class="rhythm-sheet-root" @tap="emit('close')">
    <view class="rhythm-sheet-panel" @tap.stop>
      <view class="rhythm-sheet-head">
        <text class="rhythm-sheet-title">验收设置</text>
        <button type="button" class="rhythm-sheet-close" @tap="emit('close')">完成</button>
      </view>

      <view class="rhythm-sec-label">选项布局</view>
      <QuizOptionLayoutSegment
        :model-value="optionLayout"
        @update:model-value="setOptionLayout"
      />

      <view class="rhythm-sec-label">练习节奏</view>
      <view class="rhythm-seg">
        <button
          type="button"
          class="rhythm-seg-btn"
          :class="{ active: rhythm === 'reinforce' }"
          @tap="setRhythm('reinforce')"
        >
          逐词加强
        </button>
        <button
          type="button"
          class="rhythm-seg-btn"
          :class="{ active: rhythm === 'fast' }"
          @tap="setRhythm('fast')"
        >
          极速连刷
        </button>
      </view>
      <text class="rhythm-hint">
        极速连刷答对后短闪自动跳词；逐词加强可配合下方「答对自动下一词」。
      </text>

      <view class="rhythm-sec-label">答对自动下一词</view>
      <view class="rhythm-chip-row">
        <button
          v-for="ms in autoNextOptions"
          :key="ms"
          type="button"
          class="rhythm-chip"
          :class="{ active: autoNextMs === ms }"
          @tap="pickAutoNext(ms)"
        >
          {{ labelAutoNext(ms) }}
        </button>
      </view>

      <view class="rhythm-sec-label">验收方式</view>
      <view class="toggle-row">
        <text class="toggle-label">回忆释义（先遮选项）</text>
        <button
          type="button"
          class="toggle-pill"
          :class="{ on: recallBeforeOptions }"
          @tap="setRecall(!recallBeforeOptions)"
        >
          {{ recallBeforeOptions ? "开" : "关" }}
        </button>
      </view>
      <view class="toggle-row">
        <text class="toggle-label">盲听选义（隐藏英文）</text>
        <button
          type="button"
          class="toggle-pill"
          :class="{ on: blindListen }"
          @tap="setBlindListen(!blindListen)"
        >
          {{ blindListen ? "开" : "关" }}
        </button>
      </view>
      <view class="toggle-row">
        <view class="toggle-copy">
          <text class="toggle-label">随机口音（混合听力）</text>
          <text class="toggle-sub">每张卡片随机美音/英音，并同步对应音标</text>
        </view>
        <button
          type="button"
          class="toggle-pill"
          :class="{ on: randomAccent }"
          @tap="setRandomAccent(!randomAccent)"
        >
          {{ randomAccent ? "开" : "关" }}
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { updateSettings } from "@/core/settings";
import { initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";
import {
  AUTO_NEXT_ON_CORRECT_OPTIONS,
  labelAutoNextOnCorrect,
  normalizeAutoNextOnCorrectMs,
  type AutoNextOnCorrectMs,
} from "@/utils/autoNextOnCorrect";
import { getQuizSession, quizSessionRevision, setQuizRhythm, type QuizRhythm } from "@/state/quizSession";
import QuizOptionLayoutSegment from "@/components/QuizOptionLayoutSegment.vue";
import {
  quizOptionLayoutFromSettings,
  type QuizOptionLayout,
} from "@/utils/quizOptionLayout";

defineProps<{ open: boolean }>();

const emit = defineEmits<{ close: [] }>();

const autoNextOptions = AUTO_NEXT_ON_CORRECT_OPTIONS;

const rhythm = computed((): QuizRhythm => {
  quizSessionRevision.value;
  return getQuizSession()?.rhythm ?? "reinforce";
});

const autoNextMs = computed(() =>
  normalizeAutoNextOnCorrectMs(storageRoot.value?.settings.autoNextOnCorrectMs)
);

const recallBeforeOptions = computed(
  () => storageRoot.value?.settings.recallBeforeOptions === true
);

const blindListen = computed(() => storageRoot.value?.settings.blindListen === true);

const randomAccent = computed(
  () => storageRoot.value?.settings.randomAccent === true
);

const optionLayout = computed(() =>
  quizOptionLayoutFromSettings(storageRoot.value?.settings)
);

function labelAutoNext(ms: AutoNextOnCorrectMs): string {
  return labelAutoNextOnCorrect(ms);
}

function setRhythm(mode: QuizRhythm) {
  const cur = rhythm.value;
  if (cur === mode) {
    return;
  }
  setQuizRhythm(mode);
}

function pickAutoNext(ms: AutoNextOnCorrectMs) {
  const root = initAppStorage();
  const next = updateSettings(root, { autoNextOnCorrectMs: ms }, Date.now());
  saveAppStorageRoot(next);
}

function setRecall(on: boolean) {
  const root = initAppStorage();
  saveAppStorageRoot(updateSettings(root, { recallBeforeOptions: on }, Date.now()));
}

function setBlindListen(on: boolean) {
  const root = initAppStorage();
  saveAppStorageRoot(updateSettings(root, { blindListen: on }, Date.now()));
}

function setRandomAccent(on: boolean) {
  const root = initAppStorage();
  saveAppStorageRoot(updateSettings(root, { randomAccent: on }, Date.now()));
}

function setOptionLayout(next: QuizOptionLayout) {
  const root = initAppStorage();
  if (quizOptionLayoutFromSettings(root.settings) === next) return;
  saveAppStorageRoot(updateSettings(root, { quizOptionLayout: next }, Date.now()));
}
</script>

<style scoped>
.rhythm-sheet-root {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.rhythm-sheet-panel {
  width: 100%;
  max-width: 420px;
  background: var(--surface);
  border-radius: 16px 16px 0 0;
  padding: 14px 16px calc(18px + env(safe-area-inset-bottom));
  box-sizing: border-box;
}

.rhythm-sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.rhythm-sheet-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.rhythm-sheet-close {
  border: none;
  background: transparent;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  padding: 4px 0;
}

.rhythm-sheet-close::after {
  border: none;
}

.rhythm-sec-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-2);
  letter-spacing: 0.4px;
  margin: 10px 0 8px;
  text-transform: uppercase;
}

.rhythm-seg {
  display: flex;
  gap: 8px;
}

.rhythm-seg-btn {
  flex: 1;
  margin: 0;
  height: 40px;
  line-height: 40px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  padding: 0;
}

.rhythm-seg-btn::after {
  border: none;
}

.rhythm-seg-btn.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.rhythm-hint {
  display: block;
  margin-top: 8px;
  font-size: 11px;
  line-height: 1.45;
  color: var(--ink-2);
}

.rhythm-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rhythm-chip {
  margin: 0;
  padding: 0 12px;
  height: 34px;
  line-height: 34px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
}

.rhythm-chip::after {
  border: none;
}

.rhythm-chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid var(--line-soft);
}

.toggle-row:last-child {
  border-bottom: none;
}

.toggle-copy {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 10px;
}

.toggle-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.toggle-sub {
  font-size: 11px;
  line-height: 1.4;
  color: var(--ink-2);
}

.toggle-pill {
  margin: 0;
  min-width: 52px;
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-2);
}

.toggle-pill::after {
  border: none;
}

.toggle-pill.on {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}
</style>
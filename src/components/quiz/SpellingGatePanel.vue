<template>
  <view class="spelling-gate">
    <view class="gate-head">
      <text class="gate-meaning">{{ meaningText }}</text>
      <text v-if="ipa" class="gate-ipa">{{ ipa }}</text>
    </view>

    <view class="gate-slots" aria-label="拼写填空">
      <text
        v-for="(cell, i) in displayCells"
        :key="i"
        class="gate-cell"
        :class="{ 'is-mask': cell.masked, 'is-filled': cell.masked && cell.char }"
      >
        {{ cell.char || (cell.masked ? "·" : cell.char) }}
      </text>
    </view>

    <input
      class="gate-input"
      type="text"
      autocapitalize="none"
      autocomplete="off"
      autocorrect="off"
      :value="fullInput"
      placeholder="也可整词输入"
      @input="onFullInput"
      @confirm="submitFull"
    />

    <view class="gate-keys">
      <button
        v-for="ch in mask.hintLetters"
        :key="ch"
        type="button"
        class="gate-key"
        :disabled="keyDisabled(ch)"
        @tap="pickLetter(ch)"
      >
        {{ ch }}
      </button>
    </view>

  <button type="button" class="gate-skip" @tap="emit('skip')">暂不毕业</button>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type { SpellingMask } from "@/core/scheduler/spellingGate";
import {
  buildSpellingMask,
  verifyMaskedFills,
  verifySpellingAnswer,
} from "@/core/scheduler/spellingGate";

const props = defineProps<{
  word: string;
  meaningText: string;
  ipa?: string;
}>();

const emit = defineEmits<{
  pass: [];
  skip: [];
  "play-once": [];
}>();

const mask = computed<SpellingMask>(() => buildSpellingMask(props.word));
const fills = ref<Record<number, string>>({});
const fullInput = ref("");
const playedOnce = ref(false);

interface DisplayCell {
  char: string;
  masked: boolean;
}

const displayCells = computed((): DisplayCell[] => {
  const chars = mask.value.normalized.split("");
  const maskedSet = new Set(mask.value.masked.map((m) => m.index));
  return chars.map((ch, index) => {
    if (maskedSet.has(index)) {
      return { char: fills.value[index] ?? "", masked: true };
    }
    return { char: ch, masked: false };
  });
});

function resetFills() {
  fills.value = {};
  fullInput.value = "";
}

watch(
  () => props.word,
  () => {
    resetFills();
    playedOnce.value = false;
  }
);

onMounted(() => {
  if (!playedOnce.value) {
    playedOnce.value = true;
    emit("play-once");
  }
});

function keyDisabled(ch: string): boolean {
  const remaining = mask.value.masked.filter((s) => !fills.value[s.index]);
  if (remaining.length === 0) {
    return true;
  }
  return !remaining.some((s) => s.expected === ch);
}

function pickLetter(ch: string) {
  const slot = mask.value.masked.find((s) => !fills.value[s.index] && s.expected === ch);
  if (!slot) {
    return;
  }
  fills.value = { ...fills.value, [slot.index]: ch };
  tryCompleteMasked();
}

function onFullInput(e: Event) {
  const detail = (e as CustomEvent<{ value: string }>).detail;
  const value = detail?.value ?? "";
  fullInput.value = value;
  if (verifySpellingAnswer(props.word, value)) {
    emit("pass");
  }
}

function submitFull() {
  if (verifySpellingAnswer(props.word, fullInput.value)) {
    emit("pass");
  }
}

function tryCompleteMasked() {
  if (verifyMaskedFills(mask.value, fills.value)) {
    emit("pass");
  }
}
</script>

<style scoped>
.spelling-gate {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 8px 4px 4px;
}

.gate-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
}

.gate-meaning {
  font-size: 15px;
  line-height: 1.45;
  color: var(--ink);
  font-weight: 600;
}

.gate-ipa {
  font-size: 13px;
  color: var(--ink-3);
}

.gate-slots {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
}

.gate-cell {
  min-width: 22px;
  padding: 6px 4px;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-align: center;
  color: var(--ink);
  border-bottom: 2px solid var(--line);
}

.gate-cell.is-mask {
  color: var(--ink-2);
  border-bottom-color: var(--accent);
}

.gate-cell.is-filled {
  color: var(--ink);
}

.gate-input {
  width: 100%;
  max-width: 280px;
  padding: 10px 12px;
  font-size: 16px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  text-align: center;
}

.gate-keys {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  max-width: 320px;
}

.gate-key {
  min-width: 40px;
  height: 40px;
  padding: 0 10px;
  font-size: 16px;
  font-weight: 600;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  background: var(--surface-option);
  color: var(--ink);
}

.gate-key:disabled {
  opacity: 0.35;
}

.gate-skip {
  margin-top: 4px;
  padding: 8px 12px;
  font-size: 13px;
  color: var(--ink-3);
  background: transparent;
  border: none;
}
</style>
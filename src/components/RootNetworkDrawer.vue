<template>
  <view v-if="open && rootEntry" class="root-drawer-root" @tap="onBackdropTap">
    <view class="root-drawer-backdrop" />
    <view class="root-drawer-panel" @tap.stop>
      <view class="drawer-handle" />
      <view class="drawer-head">
        <view class="head-main">
          <text class="head-kicker">词根同源网络</text>
          <view class="head-title-row">
            <text class="head-root">{{ rootEntry.root }}</text>
            <text class="head-meaning">{{ rootEntry.meaning }}</text>
          </view>
          <text class="head-count">同源词 {{ members.length }} 词 · 一词串一串</text>
        </view>
        <button type="button" class="drawer-close" @tap.stop="emit('close')">关闭</button>
      </view>

      <scroll-view scroll-y class="member-scroll">
        <view
          v-for="word in members"
          :key="word.id"
          class="member-row"
          :class="{ current: word.id === currentWordId }"
        >
          <view class="member-main">
            <view class="member-word-line">
              <text class="member-word">{{ word.word }}</text>
              <text v-if="word.id === currentWordId" class="current-tag">当前</text>
            </view>
            <text class="member-ipa">{{ ipaFor(word) }}</text>
            <text class="member-gloss">{{ word.examMeaning?.text || word.meaning }}</text>
          </view>
          <view class="member-side">
            <text class="member-status" :class="statusClass(word)">{{ statusLabel(word) }}</text>
            <button
              type="button"
              class="speaker-btn"
              :class="{ playing: speakingId === word.id }"
              @tap.stop="onSpeak(word)"
            >
              ▶
            </button>
          </view>
        </view>
      </scroll-view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { playWordReading } from "@/adapters/audio";
import { displayIpa } from "@/utils/pronunciation";
import { getEffectivePool } from "@/core/progress";
import { findProgressForWord } from "@/core/storage";
import type { PhoneticSystem } from "@/utils/pronunciation";
import type { RootEntry, WordItem, WordProgress } from "@/core/types";

const props = defineProps<{
  open: boolean;
  rootEntry: RootEntry | null;
  currentWordId: string;
  words: WordItem[];
  progress: WordProgress[];
  accent: PhoneticSystem;
}>();

const emit = defineEmits<{
  close: [];
}>();

const speakingId = ref<string | null>(null);
let speakTimer: ReturnType<typeof setTimeout> | null = null;

const wordMap = computed(() => {
  const map = new Map<string, WordItem>();
  for (const w of props.words) map.set(w.id, w);
  return map;
});

const members = computed<WordItem[]>(() => {
  if (!props.rootEntry) return [];
  return props.rootEntry.words
    .map((id) => wordMap.value.get(id))
    .filter((w): w is WordItem => Boolean(w));
});

function poolOf(word: WordItem): 1 | 2 | 3 {
  const entry = findProgressForWord(props.progress, word) ??
    props.progress.find((p) => p.wordId === word.id) ?? null;
  if (!entry) return getEffectivePool(props.progress, word.id);
  return entry.pool;
}

function statusLabel(word: WordItem): string {
  const pool = poolOf(word);
  if (pool === 1) return "已掌握";
  if (pool === 2) return "学习中";
  return "未学习";
}

function statusClass(word: WordItem): string {
  const pool = poolOf(word);
  if (pool === 1) return "st-mastered";
  if (pool === 2) return "st-learning";
  return "st-new";
}

function ipaFor(word: WordItem): string {
  return displayIpa(word, props.accent);
}

function onBackdropTap() {
  emit("close");
}

async function onSpeak(word: WordItem) {
  if (speakTimer) clearTimeout(speakTimer);
  speakingId.value = word.id;
  speakTimer = setTimeout(() => {
    speakingId.value = null;
  }, 1200);
  try {
    await playWordReading(word, { accent: props.accent });
  } catch {
    /* audio chain has its own fallbacks */
  }
}
</script>

<style scoped>
.root-drawer-root {
  position: absolute;
  inset: 0;
  z-index: 60;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.root-drawer-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(17, 17, 17, 0.28);
  backdrop-filter: blur(2px);
  animation: fade-in 0.18s ease;
}

.root-drawer-panel {
  position: relative;
  max-height: 72%;
  min-height: 210px;
  display: flex;
  flex-direction: column;
  border-radius: 18px 18px 0 0;
  border-top: 1px solid var(--line);
  background: var(--surface);
  background: color-mix(in srgb, var(--surface) 82%, transparent);
  backdrop-filter: blur(18px) saturate(1.25);
  -webkit-backdrop-filter: blur(18px) saturate(1.25);
  box-shadow: 0 -12px 34px rgba(0, 0, 0, 0.16);
  padding: 8px 16px calc(14px + env(safe-area-inset-bottom));
  animation: slide-up 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
}

.drawer-handle {
  width: 36px;
  height: 4px;
  border-radius: 2px;
  background: var(--line);
  margin: 0 auto 10px;
  flex-shrink: 0;
}

.drawer-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line-soft);
  flex-shrink: 0;
}

.head-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.head-kicker {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.8px;
  color: var(--ink-3);
}

.head-title-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.head-root {
  font-size: 20px;
  font-weight: 800;
  color: var(--ink);
  letter-spacing: -0.2px;
  line-height: 1.15;
}

.head-meaning {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-2);
}

.head-count {
  font-size: 11px;
  color: var(--ink-3);
}

.drawer-close {
  margin: 0;
  padding: 5px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink-2);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  flex-shrink: 0;
}

.drawer-close::after {
  border: none;
}

.member-scroll {
  flex: 1;
  min-height: 0;
  max-height: 52vh;
}

.member-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 2px;
  border-bottom: 1px solid var(--line-soft);
}

.member-row.current {
  padding-left: 8px;
  padding-right: 8px;
  margin: 0 -8px;
  border-left: 3px solid var(--accent);
  background: var(--surface-muted);
  border-radius: 4px;
}

.member-main {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}

.member-word-line {
  display: flex;
  align-items: center;
  gap: 6px;
}

.member-word {
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
}

.current-tag {
  font-size: 9px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 3px;
  background: var(--accent);
  color: var(--accent-contrast);
}

.member-ipa {
  font-size: 11px;
  color: var(--ink-2);
}

.member-gloss {
  font-size: 11px;
  color: var(--ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.member-side {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.member-status {
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-3);
  white-space: nowrap;
}

.member-status.st-mastered {
  color: var(--ink);
}

.member-status.st-learning {
  color: var(--ink-2);
}

.speaker-btn {
  width: 30px;
  height: 30px;
  margin: 0;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: var(--surface);
  color: var(--ink);
  font-size: 10px;
  line-height: 1;
}

.speaker-btn::after {
  border: none;
}

.speaker-btn.playing {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
}

@keyframes slide-up {
  from {
    transform: translateY(24px);
    opacity: 0.4;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>

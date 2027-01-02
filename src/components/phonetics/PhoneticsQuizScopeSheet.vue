<template>
  <view v-if="open" class="scope-sheet-root" @tap="emit('close')">
    <view class="scope-sheet-panel" @tap.stop>
      <view class="scope-sheet-head">
        <text class="scope-sheet-title">切换检验范围</text>
        <button type="button" class="scope-sheet-close" @tap="emit('close')">完成</button>
      </view>

      <view class="scope-sec-label">模式</view>
      <view class="scope-chip-row">
        <button
          type="button"
          class="scope-chip"
          :class="{ active: mode === 'group' }"
          @tap="pickMode('group')"
        >
          分组闯关
        </button>
        <button
          type="button"
          class="scope-chip"
          :class="{ active: mode === 'all' }"
          @tap="pickMode('all')"
        >
          48音标全量通关
        </button>
      </view>

      <template v-if="mode === 'group'">
        <view class="scope-sec-label">音标分组</view>
        <view class="scope-group-list">
          <button
            v-for="g in PHONEME_GROUPS"
            :key="g.id"
            type="button"
            class="scope-group-item"
            :class="{ active: groupId === g.id }"
            @tap="pickGroup(g.id)"
          >
            <text class="scope-group-title">{{ g.title }}</text>
            <text class="scope-group-sub">{{ g.subtitle }}</text>
          </button>
        </view>
      </template>
    </view>
  </view>
</template>

<script setup lang="ts">
import { PHONEME_GROUPS } from "@/data/phonicsData";
import type { QuizMode } from "@/core/phonicsQuiz";

defineProps<{
  open: boolean;
  mode: QuizMode;
  groupId: string;
}>();

const emit = defineEmits<{
  close: [];
  "pick-mode": [mode: QuizMode];
  "pick-group": [groupId: string];
}>();

function pickMode(next: QuizMode) {
  emit("pick-mode", next);
}

function pickGroup(id: string) {
  emit("pick-group", id);
}
</script>

<style scoped>
.scope-sheet-root {
  position: fixed;
  inset: 0;
  z-index: 1150;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.scope-sheet-panel {
  width: 100%;
  max-width: 420px;
  background: var(--surface);
  border-radius: 16px 16px 0 0;
  padding: 14px 16px calc(18px + env(safe-area-inset-bottom));
  box-sizing: border-box;
  max-height: min(72vh, 520px);
  overflow-y: auto;
}

.scope-sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.scope-sheet-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.scope-sheet-close {
  border: none;
  background: transparent;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  padding: 4px 0;
}

.scope-sheet-close::after {
  border: none;
}

.scope-sec-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-2);
  letter-spacing: 0.4px;
  margin: 10px 0 8px;
}

.scope-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 4px;
}

.scope-chip {
  margin: 0;
  padding: 0 14px;
  height: 36px;
  line-height: 36px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
}

.scope-chip::after {
  border: none;
}

.scope-chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.scope-group-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.scope-group-item {
  margin: 0;
  width: 100%;
  padding: 12px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  background: var(--bg);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.scope-group-item::after {
  border: none;
}

.scope-group-item.active {
  border-color: var(--ink);
  background: #f3f4f6;
}

.scope-group-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
}

.scope-group-sub {
  font-size: 11px;
  font-weight: 500;
  color: var(--ink-2);
  line-height: 1.35;
}
</style>
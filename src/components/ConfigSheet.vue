<template>
  <view v-if="open" class="cfg-sheet-root" @tap="emit('close')">
    <view class="cfg-sheet-backdrop" />
    <view class="cfg-sheet-panel" @tap.stop>
      <view class="sheet-head">
        <view class="sheet-head-text">
          <text class="sheet-title">本轮学习配置</text>
          <text class="sheet-sub">{{ subLine }}</text>
        </view>
        <button
          type="button"
          class="sheet-close"
          aria-label="关闭"
          @tap.stop="emit('close')"
        >
          <text class="sheet-close-x">×</text>
        </button>
      </view>

      <view v-if="cooldownHint" class="cfg-hint">{{ cooldownHint }}</view>

      <view class="cfg-body">
        <view class="pool-grid">
          <button
            v-for="card in poolCards"
            :key="card.mode"
            type="button"
            class="pool-card"
            :class="{ selected: scheduleMode === card.mode }"
            @tap="emit('selectMode', card.mode)"
          >
            <view class="pool-card-top">
              <text class="pool-card-label">{{ card.title }}</text>
              <text class="pool-card-badge">{{ card.badge }}</text>
            </view>
            <text class="pool-card-sub">{{ card.sub }}</text>
          </button>
        </view>

        <view class="size-block">
          <text class="size-label">本轮词数</text>
          <view class="size-seg">
            <button
              type="button"
              class="size-opt"
              :class="{ active: groupSize === 10 }"
              @tap="emit('selectSize', 10)"
            >
              <text>10 词</text>
            </button>
            <button
              type="button"
              class="size-opt"
              :class="{ active: groupSize === 20 }"
              @tap="emit('selectSize', 20)"
            >
              <text>20 词</text>
            </button>
            <button
              type="button"
              class="size-opt"
              :class="{ active: groupSize === 30 }"
              @tap="emit('selectSize', 30)"
            >
              <text>30 词</text>
            </button>
            <button
              type="button"
              class="size-opt size-opt--custom"
              :class="{ active: isCustomSize }"
              @tap="emit('customSize')"
            >
              <text>自定义 {{ customDisplay }} 词</text>
              <text class="size-pencil">✎</text>
            </button>
          </view>
        </view>
      </view>

      <button
        type="button"
        class="cfg-confirm"
        :disabled="plannedCount === 0"
        @tap="emit('confirm')"
      >
        {{ plannedCount > 0 ? `开始本组 ${plannedCount} 词 →` : "暂无可学词" }}
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import type { ScheduleMode } from "@/core/types";

export interface PoolCardItem {
  mode: ScheduleMode;
  title: string;
  badge: string;
  sub: string;
}

defineProps<{
  open: boolean;
  scheduleMode: ScheduleMode;
  groupSize: number;
  poolCards: PoolCardItem[];
  subLine: string;
  cooldownHint: string;
  plannedCount: number;
  isCustomSize: boolean;
  customDisplay: number;
}>();

const emit = defineEmits<{
  close: [];
  selectMode: [mode: ScheduleMode];
  selectSize: [size: number];
  customSize: [];
  confirm: [];
}>();
</script>

<style scoped>
.cfg-sheet-root {
  position: absolute;
  inset: 0;
  z-index: 70;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.cfg-sheet-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(17, 17, 17, 0.3);
  animation: cfg-fade-in 0.16s ease;
}

.cfg-sheet-panel {
  position: relative;
  max-height: 82%;
  display: flex;
  flex-direction: column;
  border-radius: 18px 18px 0 0;
  border-top: 1px solid var(--line);
  background: var(--surface);
  box-shadow: 0 -12px 34px rgba(0, 0, 0, 0.16);
  padding: 14px 16px calc(14px + env(safe-area-inset-bottom));
  animation: cfg-slide-up 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
}

.sheet-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line-soft);
  flex-shrink: 0;
}

.sheet-head-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.sheet-title {
  font-size: 15px;
  font-weight: 800;
  color: var(--ink);
}

.sheet-sub {
  font-size: 11px;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 轻量圆形关闭按钮：28×28 浅灰圆底 + 居中 × */
.sheet-close {
  width: 28px;
  height: 28px;
  min-width: 28px;
  max-width: 28px;
  padding: 0;
  margin: 0;
  border: none;
  border-radius: 50%;
  background: var(--surface-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  line-height: 1;
  overflow: hidden;
}

.sheet-close::after {
  border: none;
}

.sheet-close-x {
  font-size: 16px;
  color: var(--ink-2);
  line-height: 1;
}

.cfg-hint {
  margin-top: 10px;
  font-size: 12px;
  color: var(--ink-2);
}

.cfg-body {
  padding-top: 12px;
}

/* 2×2 严格等宽网格：左右边缘与标题、确认键严格对齐 */
.pool-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  width: 100%;
}

.pool-card {
  width: 100%;
  margin: 0;
  min-width: 0;
  border: 1px solid var(--line);
  background: var(--surface-muted);
  color: var(--ink);
  border-radius: 12px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  text-align: left;
  line-height: 1.3;
  box-sizing: border-box;
}

.pool-card::after {
  border: none;
}

.pool-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
}

.pool-card-label {
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pool-card-badge {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-2);
  background: var(--surface);
  border-radius: 999px;
  padding: 1px 6px;
  line-height: 1.4;
}

.pool-card-sub {
  font-size: 11px;
  color: var(--ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pool-card.selected {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-contrast);
}

.pool-card.selected .pool-card-badge {
  color: var(--accent-contrast);
  background: transparent;
  border: 1px solid var(--accent-contrast);
}

.pool-card.selected .pool-card-sub {
  color: var(--accent-contrast);
  opacity: 0.75;
}

/* 本轮词数：浅灰圆角容器内的分段滑块 */
.size-block {
  margin-top: 14px;
}

.size-label {
  display: block;
  font-size: 12px;
  color: var(--ink-2);
  margin-bottom: 8px;
}

.size-seg {
  display: flex;
  align-items: stretch;
  width: 100%;
  padding: 4px;
  background: var(--surface-muted);
  border-radius: 12px;
  gap: 2px;
  box-sizing: border-box;
}

.size-opt {
  flex: 1 1 0;
  min-width: 0;
  margin: 0;
  padding: 9px 2px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  white-space: nowrap;
  line-height: 1.2;
}

.size-opt::after {
  border: none;
}

.size-opt--custom {
  /* 最长项（自定义 + 铅笔图标）多分一点宽度，杜绝省略号截断 */
  flex: 1.4 1 0;
}

.size-opt.active {
  background: var(--accent);
  color: var(--accent-contrast);
}

.size-pencil {
  font-size: 12px;
  line-height: 1;
}

/* 底部主确认键：48px 大圆角胶囊 */
.cfg-confirm {
  width: 100%;
  height: 48px;
  line-height: 48px;
  margin: 16px 0 0;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 15px;
  font-weight: 700;
  text-align: center;
}

.cfg-confirm::after {
  border: none;
}

.cfg-confirm[disabled] {
  background: var(--surface-muted);
  color: var(--ink-3);
}

@keyframes cfg-slide-up {
  from {
    transform: translateY(26px);
    opacity: 0.3;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

@keyframes cfg-fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>

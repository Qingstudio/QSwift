<template>
  <view class="word-stage" :class="layout === 'grid' ? 'is-grid' : 'is-list'">
    <view class="badge-row">
      <view
        v-if="badgeText"
        class="status-badge"
        :class="{ 'is-consolidating': requeuePending }"
      >
        <text v-if="isStar" class="badge-star">★</text>
        <text class="badge-text">{{ badgeText }}</text>
      </view>
    </view>

    <view v-if="faceHidden" class="blind-slot" @tap="emit('replay')">
      <button type="button" class="blind-replay-btn" @tap.stop="emit('replay')">
        <text class="replay-icon">▶</text>
        <text>重播</text>
      </button>
    </view>
    <view v-else class="word-face" @tap="emit('replay')">
      <text class="word-head" :style="{ fontSize: wordFontSize }">
        {{ word }}
      </text>
      <view class="syllable-row">
        <rich-text
          v-if="showSyllable && syllableNodes"
          class="syllable-rich"
          :nodes="syllableNodes"
        />
      </view>
      <view class="ipa-row">
        <template v-if="showIpa">
          <text class="ipa-accent">{{ accent === "uk" ? "英" : "美" }}</text>
          <text class="ipa-value">{{ ipa }}</text>
        </template>
      </view>
    </view>

    <!-- 固定高度助记槽位：未答题时透明占位，答题后渐显，避免垂直位移 -->
    <view class="mnemonic-slot" :class="{ 'is-visible': mnemonicVisible }">
      <view v-if="mnemonicText" class="mnemonic-card">
        <text class="mnemonic-label">💡 词根助记：</text>
        <text class="mnemonic-body">{{ mnemonicText }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { PhoneticSystem } from "@/utils/pronunciation";
import type { QuizOptionLayout } from "@/utils/quizOptionLayout";

const props = withDefaults(
  defineProps<{
    layout: QuizOptionLayout;
    word: string;
    ipa: string;
    accent: PhoneticSystem;
    wordFontSize: string;
    syllableNodes: string;
    showSyllable: boolean;
    showIpa: boolean;
    faceHidden: boolean;
    isStar: boolean;
    requeuePending: boolean;
    mnemonicVisible: boolean;
    mnemonicText: string;
  }>(),
  {
  }
);

const emit = defineEmits<{
  replay: [];
}>();

const badgeText = computed(() => {
  if (props.isStar) {
    return props.requeuePending ? "★ 重点词 · 本轮稍后巩固" : "★ 重点词";
  }
  return props.requeuePending ? "本轮稍后巩固" : "";
});
</script>

<style scoped>
.word-stage {
  flex: 0 0 auto;
  width: 100%;
  padding: 14px 16px 12px;
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: 14px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.025);
  display: flex;
  flex-direction: column;
}

.word-stage.is-list {
  align-items: flex-start;
  text-align: left;
}

.word-stage.is-grid {
  align-items: center;
  text-align: center;
}

.badge-row {
  width: 100%;
  height: 24px;
  flex: 0 0 24px;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
}

.is-grid .badge-row {
  justify-content: flex-start;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--star-bg);
  color: var(--star-ink);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  transition: background-color 0.22s ease, color 0.22s ease;
}

.status-badge.is-consolidating {
  background: var(--star-bg);
  color: var(--ink-2);
  animation: badge-soft-in 0.24s ease;
}

.badge-star {
  color: var(--star);
  font-size: 11px;
}

.badge-text {
  white-space: nowrap;
}

@keyframes badge-soft-in {
  from {
    opacity: 0.6;
    transform: translateX(-2px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

.word-face,
.blind-slot {
  width: 100%;
  height: 116px;
  flex: 0 0 116px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
}

.is-list .word-face,
.is-list .blind-slot {
  align-items: flex-start;
}

.is-grid .word-face,
.is-grid .blind-slot {
  align-items: center;
}

.word-head {
  font-weight: 800;
  color: var(--ink);
  line-height: 1.12;
  letter-spacing: -0.4px;
  white-space: nowrap;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.syllable-row {
  width: 100%;
  height: 20px;
  flex: 0 0 20px;
  display: flex;
  align-items: center;
}

.is-grid .syllable-row {
  justify-content: center;
}

.syllable-rich {
  font-size: 14px;
  font-weight: 500;
  color: var(--ink-2);
  line-height: 20px;
}

.ipa-row {
  width: 100%;
  height: 24px;
  flex: 0 0 24px;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 5px;
}

.is-grid .ipa-row {
  justify-content: center;
}

.ipa-accent {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-2);
}

.ipa-value {
  font-size: 13px;
  color: var(--ink-2);
  line-height: 1.2;
}

.blind-replay-btn {
  margin: 0;
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid var(--hairline);
  background: var(--bg);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.blind-replay-btn::after {
  border: none;
}

.replay-icon {
  font-size: 10px;
}

.mnemonic-slot {
  width: 100%;
  height: 62px;
  flex: 0 0 62px;
  margin-top: 4px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.22s ease;
}

.mnemonic-slot.is-visible {
  opacity: 1;
  pointer-events: auto;
}

.mnemonic-card {
  width: 100%;
  height: 100%;
  color: var(--ink);
  display: flex;
  flex-wrap: wrap;
  align-content: center;
  justify-content: center;
  gap: 2px 6px;
  font-size: 15px;
  line-height: 1.5;
  text-align: center;
  overflow: hidden;
}

.mnemonic-label {
  font-weight: 700;
  white-space: nowrap;
}

.mnemonic-body {
  flex: 0 1 auto;
  max-width: 100%;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
</style>

<style>
/* rich-text 内部节点无法被 scoped 选择器命中 */
.syl-dot {
  color: var(--ink-3);
  font-weight: 400;
  margin: 0 5px;
}

.syl-stress {
  font-weight: 800;
  color: var(--ink);
}
</style>

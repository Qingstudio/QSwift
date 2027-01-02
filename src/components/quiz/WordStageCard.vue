<template>
  <view class="word-stage" :class="layout === 'grid' ? 'is-grid' : 'is-list'">
    <WordStageStatusBar
      :is-star="isStar"
      :requeue-pending="requeuePending"
      :stage-feedback="stageFeedback"
      :badge-text="badgeText"
      @slow="emit('slow')"
    />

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
        <button
          v-else-if="ipaMasked"
          type="button"
          class="ipa-mask-btn"
          @tap.stop="emit('reveal-ipa')"
        >
          看音标
        </button>
      </view>
    </view>

    <WordStageFeedbackDetail
      :visible="mnemonicVisible"
      :mnemonic-text="mnemonicText"
      :highlight-word="word"
      :rare-meanings="rareMeanings"
      :example="example"
    />
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import WordStageFeedbackDetail from "@/components/quiz/WordStageFeedbackDetail.vue";
import WordStageStatusBar from "@/components/quiz/WordStageStatusBar.vue";
import type { WordExample } from "@/core/types";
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
    /** 作答前音标遮蔽态：显示「看音标」按钮，揭开计为使用提示 */
    ipaMasked?: boolean;
    faceHidden: boolean;
    isStar: boolean;
    requeuePending: boolean;
    mnemonicVisible: boolean;
    mnemonicText: string;
    rareMeanings?: string[];
    example?: WordExample;
    stageFeedback?: string;
  }>(),
  {
    stageFeedback: "",
  }
);

const emit = defineEmits<{
  replay: [];
  slow: [];
  "reveal-ipa": [];
}>();

const badgeText = computed(() => {
  if (props.isStar) {
    return props.requeuePending ? "★ 重点词 · 本轮稍后巩固" : "★ 重点词";
  }
  return props.requeuePending ? "本轮稍后巩固" : "";
});
</script>

<style scoped>
/* 顶部展示卡：高度恒定（固定占位），单词/音标/助记统一走同一条中心纵轴 */
.word-stage {
  flex: 0 0 auto;
  width: 100%;
  /* 随视口高度自适应：高屏保持 16px，矮屏（如安卓三键导航占位）收紧到 12px */
  padding: clamp(12px, 2vh, 16px);
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: 14px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.025);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.word-face,
.blind-slot {
  width: 100%;
  height: clamp(92px, 14.5vh, 116px);
  flex: 0 0 clamp(92px, 14.5vh, 116px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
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
  justify-content: center;
  gap: 5px;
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

/* 音标遮蔽按钮：浅灰占位，与行高一致，揭开后即消失 */
.ipa-mask-btn {
  margin: 0;
  height: 24px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  border: 1px dashed var(--line);
  background: var(--surface-muted);
  color: var(--ink-3);
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
}

.ipa-mask-btn::after {
  border: none;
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

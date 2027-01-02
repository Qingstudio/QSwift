<template>
  <view class="feedback-detail" :class="{ 'is-visible': visible }">
    <view v-if="mnemonicText" class="mnemonic-card">
      <text class="mnemonic-label">💡</text>
      <text class="mnemonic-body">{{ mnemonicText }}</text>
    </view>

    <view
      v-if="visible && hasExtras"
      class="extras-block"
      :class="{ 'extras-block--separated': Boolean(mnemonicText) }"
    >
      <view v-if="rareLine" class="rare-row">
        <text class="rare-prefix">僻义：</text>
        <text class="rare-text">{{ rareLine }}</text>
      </view>
      <view v-if="example?.en" class="example-block">
        <rich-text class="example-en" :nodes="exampleEnNodes" />
        <text v-if="example.zh" class="example-zh">{{ example.zh }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { WordExample } from "@/core/types";
import { formatExampleEnHtml } from "@/utils/wordExampleHighlight";

const props = defineProps<{
  visible: boolean;
  mnemonicText: string;
  highlightWord: string;
  rareMeanings?: string[];
  example?: WordExample;
}>();

const rareLine = computed(() => {
  const items = (props.rareMeanings ?? []).map((s) => s.trim()).filter(Boolean);
  return items.length ? items.join(" / ") : "";
});

const hasExtras = computed(() => Boolean(rareLine.value || props.example?.en));

const exampleEnNodes = computed(() => {
  const ex = props.example;
  if (!ex?.en) {
    return "";
  }
  return formatExampleEnHtml(props.highlightWord, ex.en);
});
</script>

<style scoped>
.feedback-detail {
  width: 100%;
  min-height: clamp(46px, 7.65vh, 62px);
  margin-top: 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.22s ease;
}

.feedback-detail.is-visible {
  opacity: 1;
  pointer-events: auto;
}

.mnemonic-card {
  max-width: 85%;
  display: flex;
  flex-wrap: nowrap;
  align-items: flex-start;
  justify-content: center;
  gap: 2px 6px;
  color: var(--ink);
  font-size: 15px;
  line-height: 1.5;
  text-align: center;
}

.mnemonic-label {
  flex: 0 0 auto;
  font-weight: 700;
  white-space: nowrap;
}

.mnemonic-body {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.extras-block {
  width: 100%;
  max-width: 92%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 2px;
}

.extras-block--separated {
  border-top: 1px solid var(--hairline);
}

.rare-row {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: center;
  gap: 0 4px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--ink-3);
}

.rare-prefix {
  flex: 0 0 auto;
  font-weight: 600;
  color: var(--ink-3);
}

.rare-text {
  flex: 1 1 auto;
  min-width: 0;
  text-align: center;
  font-weight: 500;
}

.example-block {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}

.example-en {
  font-size: 13px;
  line-height: 1.5;
  color: var(--ink-2);
  font-weight: 500;
}

.example-zh {
  font-size: 12px;
  line-height: 1.45;
  color: var(--ink-3);
  font-weight: 400;
}
</style>

<style>
.ex-word-hl {
  color: var(--accent);
  font-weight: 650;
}
</style>
<template>
  <view v-if="open" class="import-root" @tap="emit('close')">
    <view class="import-backdrop" />
    <view class="import-panel" @tap.stop>
      <view class="sheet-head">
        <view class="sheet-head-text">
          <text class="sheet-title">从文本导入词单</text>
          <text class="sheet-sub">粘贴文章或单词列表，本地匹配内置词库</text>
        </view>
        <button type="button" class="sheet-close" @tap.stop="emit('close')">关闭</button>
      </view>

      <view class="field-block">
        <text class="field-label">词单名称</text>
        <input
          v-model="deckName"
          class="field-input"
          type="text"
          maxlength="40"
          placeholder="例如：本周外刊精读"
        />
      </view>

      <view class="field-block field-block--grow">
        <text class="field-label">粘贴英文内容</text>
        <textarea
          v-model="rawText"
          class="field-textarea"
          :maxlength="50000"
          placeholder="支持段落、外刊摘录或每行一词的列表…"
          :auto-height="false"
        />
      </view>

      <view v-if="vocabLoading" class="preview-line muted">正在加载词库索引…</view>
      <view v-else-if="preview" class="preview-block">
        <text class="preview-line">
          识别出 {{ preview.matchedWordIds.length }} 个词库收录词（其中
          {{ preview.alreadyMasteredCount }} 个已掌握，{{ toLearnCount }} 个待学）
        </text>
        <label class="skip-row" @tap.stop="skipMastered = !skipMastered">
          <view class="skip-box" :class="{ on: skipMastered }">{{ skipMastered ? "✓" : "" }}</view>
          <text class="skip-text">创建时跳过已掌握词</text>
        </label>
        <text v-if="preview.unmatchedTokens.length > 0" class="preview-unmatched">
          未收录预览：{{ unmatchedPreview }}
        </text>
      </view>

      <button
        type="button"
        class="create-btn"
        :disabled="createDisabled"
        @tap.stop="onCreate"
      >
        {{ creating ? "创建中…" : "创建并开始学习" }}
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { invalidateDeckPackCache } from "@/adapters/deck/loadDeck";
import { loadUnionVocab } from "@/adapters/deck/vocabUnion";
import {
  createCustomDeckId,
  parseImportedText,
  upsertCustomDeck,
  wordIdsForCustomDeck,
  type VocabIndex,
} from "@/core/importer";
import { buildProgressIndex } from "@/core/progressIndex";
import type { WordProgress } from "@/core/types";
import { getStorageIO } from "@/state/appStorage";

const props = defineProps<{
  open: boolean;
  progress: WordProgress[];
}>();

const emit = defineEmits<{
  close: [];
  created: [deckId: string];
}>();

const deckName = ref("");
const rawText = ref("");
const skipMastered = ref(true);
const vocabLoading = ref(false);
const vocabIndex = ref<VocabIndex | null>(null);
const creating = ref(false);

const progressMap = computed(() => buildProgressIndex(props.progress));

const preview = computed(() => {
  if (!vocabIndex.value || !rawText.value.trim()) return null;
  return parseImportedText({
    text: rawText.value,
    vocabIndex: vocabIndex.value,
    progressMap: progressMap.value,
    filterStopWords: true,
  });
});

const toLearnCount = computed(() => {
  if (!preview.value) return 0;
  return preview.value.matchedWordIds.length - preview.value.alreadyMasteredCount;
});

const unmatchedPreview = computed(() => {
  const list = preview.value?.unmatchedTokens ?? [];
  const shown = list.slice(0, 12);
  const tail = list.length > 12 ? ` 等 ${list.length} 个` : "";
  return shown.join("、") + tail;
});

const createDisabled = computed(() => {
  if (creating.value || vocabLoading.value || !preview.value) return true;
  if (!deckName.value.trim()) return true;
  const ids = wordIdsForCustomDeck(
    preview.value.matchedWordIds,
    progressMap.value,
    skipMastered.value
  );
  return ids.length === 0;
});

async function ensureVocabIndex() {
  if (vocabIndex.value) return;
  vocabLoading.value = true;
  try {
    const { index } = await loadUnionVocab();
    vocabIndex.value = index;
  } catch {
    uni.showToast({ title: "词库索引加载失败", icon: "none" });
  } finally {
    vocabLoading.value = false;
  }
}

watch(
  () => props.open,
  (v) => {
    if (v) {
      void ensureVocabIndex();
    } else {
      creating.value = false;
    }
  },
  { immediate: true }
);

function onCreate() {
  if (createDisabled.value || !preview.value) return;
  creating.value = true;
  const now = Date.now();
  const wordIds = wordIdsForCustomDeck(
    preview.value.matchedWordIds,
    progressMap.value,
    skipMastered.value
  );
  const id = createCustomDeckId(now);
  const name = deckName.value.trim();
  upsertCustomDeck(getStorageIO(), {
    id,
    name,
    wordIds,
    createdAt: now,
  });
  invalidateDeckPackCache(id);
  uni.showToast({ title: `已创建 ${wordIds.length} 词`, icon: "none" });
  emit("created", id);
  emit("close");
  deckName.value = "";
  rawText.value = "";
  creating.value = false;
}
</script>

<style scoped>
.import-root {
  position: absolute;
  inset: 0;
  z-index: 80;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.import-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(17, 17, 17, 0.32);
  animation: fade-in 0.16s ease;
}

.import-panel {
  position: relative;
  max-height: 88%;
  display: flex;
  flex-direction: column;
  border-radius: 18px 18px 0 0;
  border-top: 1px solid var(--line);
  background: var(--surface);
  box-shadow: 0 -12px 34px rgba(0, 0, 0, 0.16);
  padding: 14px 16px calc(14px + env(safe-area-inset-bottom));
  box-sizing: border-box;
  animation: slide-up 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.sheet-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line-soft);
  flex-shrink: 0;
}

.sheet-head-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sheet-title {
  font-size: 15px;
  font-weight: 800;
  color: var(--ink);
}

.sheet-sub {
  font-size: 11px;
  color: var(--ink-3);
}

.sheet-close {
  margin: 0;
  padding: 5px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink-2);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
}

.sheet-close::after {
  border: none;
}

.field-block {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex-shrink: 0;
}

.field-block--grow {
  flex: 1;
  min-height: 0;
}

.field-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-2);
}

.field-input {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  font-size: 13px;
  color: var(--ink);
  background: var(--surface-muted);
}

.field-textarea {
  flex: 1;
  min-height: 120px;
  max-height: 28vh;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  padding: 10px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--ink);
  background: var(--surface-muted);
  width: 100%;
  box-sizing: border-box;
}

.preview-block {
  margin-top: 10px;
  padding: 10px;
  border: 1px solid var(--line-soft);
  border-radius: var(--radius-md);
  background: var(--surface-muted);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.preview-line {
  font-size: 12px;
  line-height: 1.45;
  color: var(--ink);
}

.preview-line.muted {
  color: var(--ink-3);
}

.preview-unmatched {
  font-size: 10px;
  line-height: 1.4;
  color: var(--ink-3);
}

.skip-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.skip-box {
  width: 16px;
  height: 16px;
  border-radius: 3px;
  border: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 800;
  color: var(--accent-contrast);
  background: var(--surface);
}

.skip-box.on {
  background: var(--accent);
  border-color: var(--accent);
}

.skip-text {
  font-size: 11px;
  color: var(--ink-2);
}

.create-btn {
  margin-top: 12px;
  padding: 11px 14px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-md);
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 13px;
  font-weight: 800;
  line-height: 1.2;
  flex-shrink: 0;
}

.create-btn[disabled] {
  opacity: 0.45;
}

.create-btn::after {
  border: none;
}

@keyframes slide-up {
  from {
    transform: translateY(26px);
    opacity: 0.3;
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
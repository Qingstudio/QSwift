<template>
  <view class="chart-pane">
    <view
      v-if="toolbarOverlayOpen"
      class="toolbar-backdrop"
      @tap="closeToolbarPopovers"
    />

    <view class="chart-toolbar">
      <PhoneticsCategorySelect
        ref="categorySelectRef"
        :model-value="dropdownCategoryKey"
        @pick="onCategoryPick"
        @menu-open-change="categoryMenuOpen = $event"
      />
      <PhoneticsChartLeadControl
        :playing="leadReading"
        :play-label="leadPlayLabel"
        :config-summary="leadConfigSummary"
        :settings-open="leadSettingsOpen"
        :play-repeat="playRepeat"
        :pause-ms="pauseMs"
        :read-content="readContent"
        @toggle-play="toggleLead"
        @toggle-settings="toggleLeadSettings"
        @pick-repeat="onPickPlayRepeat"
        @pick-pause="onPickPauseMs"
        @pick-read-content="onPickReadContent"
      />
    </view>

    <view v-if="isFocusMode && showTapHint" class="ph-hint-bubble">
      <text>点击音标或例词卡片即可发音</text>
      <button type="button" class="ph-hint-close" @tap="dismissTapHint">×</button>
    </view>

    <view v-if="isFocusMode && selected" class="ph-card-panel">
      <view class="ph-card">
        <view class="ph-card-symbol" @tap="onTapSymbolCard">
          <view class="ph-card-head">
            <text class="ph-sym">{{ displayIpa(selected, accent) }}</text>
            <button
              type="button"
              class="ph-speak-btn"
              aria-label="朗读音标"
              @tap.stop="onTapSymbolCard"
            >
              <view class="ph-speak-icon" aria-hidden="true" />
            </button>
          </view>
          <text class="ph-tag">{{ selected.tag }}</text>
        </view>

        <view
          class="ph-ex-card ph-ex-card--solo"
          @tap.stop="onTapExample"
        >
          <text class="ph-ex-word">{{ selected.example.word }}</text>
          <text class="ph-ex-ipa">{{ exampleIpa(selected, accent) }}</text>
          <text class="ph-ex-mean">{{ selected.example.meaning }}</text>
        </view>
      </view>
    </view>

    <scroll-view
      class="ph-scroll"
      scroll-y
      :scroll-top="gridScrollTop"
      :scroll-into-view="cellScrollInto"
      :scroll-with-animation="scrollAnimate"
    >
      <template v-if="isOverviewMode">
        <view
          v-for="g in PHONEME_GROUPS"
          :key="g.id"
          class="ph-group-block"
        >
          <view class="ph-group-head">
            <text class="ph-group-title">{{ g.title }}</text>
            <text class="ph-group-sub">{{ g.subtitle }}</text>
          </view>
          <view class="ph-grid">
            <view
              v-for="item in phonemesInGroup(g.id)"
              :id="phonemeCellId(item.id)"
              :key="item.id"
              class="ph-cell"
              @tap="onSelectPhoneme(item)"
            >
              <text>{{ displayIpa(item, accent) }}</text>
            </view>
          </view>
        </view>
      </template>

      <view v-else-if="focusPhonemes.length" class="ph-group-block ph-group-block--solo">
        <view class="ph-grid">
          <view
            v-for="item in focusPhonemes"
            :id="phonemeCellId(item.id)"
            :key="item.id"
            class="ph-cell"
            :class="{ selected: selectedId === item.id }"
            @tap="onSelectPhoneme(item)"
          >
            <text>{{ displayIpa(item, accent) }}</text>
          </view>
        </view>
      </view>
    </scroll-view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import PhoneticsCategorySelect from "@/components/phonetics/PhoneticsCategorySelect.vue";
import PhoneticsChartLeadControl from "@/components/phonetics/PhoneticsChartLeadControl.vue";
import { playPhoneticsAudio, stop } from "@/adapters/audio";
import {
  PHONEME_GROUPS,
  phonemesInGroup,
  phonemesInChartFilter,
  chartFilterForGroupId,
  type PhonemeItem,
  type PhoneticsChartCategoryKey,
  type PhoneticsChartFilterId,
} from "@/data/phonicsData";
import { updateSettings } from "@/core/settings";
import type { StorageRoot } from "@/core/types";
import { initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";
import {
  displayIpa,
  exampleIpa,
  phonemeCellId,
  phonemeTtsText,
  PHONETICS_READ_CONTENT_KEY,
  PHONETICS_TAP_HINT_KEY,
  type PhoneticsReadContent,
} from "@/utils/phoneticsUi";
import type { PronunciationAccent } from "@/utils/pronunciation";
import {
  flatPhonemeList,
  usePhoneticsLeadReading,
} from "@/composables/usePhoneticsLeadReading";
import {
  normalizePauseMs,
  pauseSecLabel,
  type PauseMsStep,
} from "@/utils/listUi";

const props = defineProps<{
  accent: PronunciationAccent;
}>();

const PLAYBACK_RATE = 0.95;

const categoryKey = ref<PhoneticsChartCategoryKey>("all");
const selectedId = ref<string | null>(null);
const gridScrollTop = ref(0);
const scrollAnimate = ref(false);
const cellScrollInto = ref("");
const leadSettingsOpen = ref(false);
const showTapHint = ref(false);
const readContent = ref<PhoneticsReadContent>("symbol_only");
const categorySelectRef = ref<InstanceType<typeof PhoneticsCategorySelect> | null>(
  null
);
const categoryMenuOpen = ref(false);

let tapPlayGen = 0;

const {
  leadReading,
  haltPlayback,
  pauseLeadReading,
  startLeadFromId,
  clearTimers,
} = usePhoneticsLeadReading();

const settings = computed(() => storageRoot.value?.settings);
const playRepeat = computed<1 | 2 | 3>(() => {
  const v = settings.value?.playRepeat;
  return v === 1 || v === 2 || v === 3 ? v : 2;
});
const pauseMs = computed<PauseMsStep>(() =>
  normalizePauseMs(settings.value?.pauseMs)
);

const leadConfigSummary = computed(
  () => `${playRepeat.value}x · ${pauseSecLabel(pauseMs.value)} ▾`
);

const leadPlayLabel = computed(() =>
  leadReading.value ? "■ 领读中" : "▶ 领读"
);

const isOverviewMode = computed(
  () => categoryKey.value === "all" && !selectedId.value
);

const isFocusMode = computed(() => !isOverviewMode.value);

const dropdownCategoryKey = computed((): PhoneticsChartCategoryKey => {
  if (isOverviewMode.value) return "all";
  if (categoryKey.value !== "all") return categoryKey.value;
  if (selectedId.value) {
    const item = flatPhonemeList().find((p) => p.id === selectedId.value);
    if (item) {
      return chartFilterForGroupId(item.groupId) ?? categoryKey.value;
    }
  }
  return categoryKey.value;
});

const focusPhonemes = computed((): PhonemeItem[] => {
  if (isOverviewMode.value) return [];
  const key = dropdownCategoryKey.value;
  if (key === "all") return [];
  return phonemesInChartFilter(key);
});

const selected = computed(() => {
  if (!selectedId.value) return null;
  return flatPhonemeList().find((p) => p.id === selectedId.value) ?? null;
});

const toolbarOverlayOpen = computed(
  () => leadSettingsOpen.value || categoryMenuOpen.value
);

function loadLocalPrefs() {
  try {
    if (typeof localStorage !== "undefined") {
      if (localStorage.getItem(PHONETICS_TAP_HINT_KEY) !== "1") {
        showTapHint.value = true;
      }
      const rc = localStorage.getItem(PHONETICS_READ_CONTENT_KEY);
      if (rc === "symbol_only" || rc === "with_examples") {
        readContent.value = rc;
      }
    }
  } catch {
    /* ignore */
  }
}

loadLocalPrefs();

function dismissTapHint() {
  showTapHint.value = false;
  try {
    localStorage?.setItem(PHONETICS_TAP_HINT_KEY, "1");
  } catch {
    /* ignore */
  }
}

function persistSettings(patch: Partial<StorageRoot["settings"]>) {
  const now = Date.now();
  const root = initAppStorage();
  const next = updateSettings(root, patch, now);
  saveAppStorageRoot(next);
}

function scrollGridToTop() {
  scrollAnimate.value = false;
  gridScrollTop.value = gridScrollTop.value === 0 ? 0.01 : 0;
}

function scrollCellInto(id: string) {
  cellScrollInto.value = "";
  setTimeout(() => {
    cellScrollInto.value = phonemeCellId(id);
  }, 40);
}

function enterFocus(item: PhonemeItem) {
  const filter = chartFilterForGroupId(item.groupId);
  categoryKey.value = filter ?? "all";
  selectedId.value = item.id;
  scrollGridToTop();
}

function exitToOverview() {
  selectedId.value = null;
  categoryKey.value = "all";
  scrollGridToTop();
}

function leadContext() {
  return {
    accent: props.accent,
    playRepeat: playRepeat.value,
    pauseMs: pauseMs.value,
    readContent: readContent.value,
    onSelectId: (item: PhonemeItem) => {
      const filter = chartFilterForGroupId(item.groupId);
      categoryKey.value = filter ?? categoryKey.value;
      selectedId.value = item.id;
    },
    onScrollToId: (id: string) => scrollCellInto(id),
  };
}

function toggleLead() {
  if (leadReading.value) {
    pauseLeadReading();
    return;
  }
  if (isOverviewMode.value) {
    const first = flatPhonemeList()[0];
    if (first) enterFocus(first);
  }
  const startId = selectedId.value ?? flatPhonemeList()[0]?.id ?? null;
  if (startId) startLeadFromId(startId, leadContext());
}

async function playTapFeedback(text: string, kind: "prompt" | "word") {
  if (showTapHint.value) dismissTapHint();
  tapPlayGen += 1;
  haltPlayback();
  try {
    await playPhoneticsAudio(kind, text, { accent: props.accent, rate: PLAYBACK_RATE });
  } catch (e) {
    console.warn("[phonetics] tap play", e);
  }
}

function onTapSymbolCard() {
  if (!selected.value || leadReading.value) return;
  void playTapFeedback(phonemeTtsText(selected.value), "prompt");
}

function onTapExample() {
  if (!selected.value || leadReading.value) return;
  void playTapFeedback(selected.value.example.word, "word");
}

function onSelectPhoneme(item: PhonemeItem) {
  if (leadReading.value) {
    haltPlayback();
    enterFocus(item);
    startLeadFromId(item.id, leadContext());
    return;
  }

  if (isFocusMode.value && selectedId.value === item.id) {
    exitToOverview();
    return;
  }

  enterFocus(item);
  void playTapFeedback(phonemeTtsText(item), "prompt");
}

function applyCategoryFocus(key: PhoneticsChartCategoryKey) {
  if (key === "all") {
    if (leadReading.value) pauseLeadReading();
    exitToOverview();
    return;
  }

  const first = phonemesInChartFilter(key as PhoneticsChartFilterId)[0];
  if (!first) return;

  if (leadReading.value) {
    haltPlayback();
    categoryKey.value = key;
    enterFocus(first);
    startLeadFromId(first.id, leadContext());
    return;
  }

  categoryKey.value = key;
  enterFocus(first);
  void playTapFeedback(phonemeTtsText(first), "prompt");
}

function onCategoryPick(key: PhoneticsChartCategoryKey) {
  applyCategoryFocus(key);
}

function toggleLeadSettings() {
  leadSettingsOpen.value = !leadSettingsOpen.value;
}

function closeToolbarPopovers() {
  leadSettingsOpen.value = false;
  categoryMenuOpen.value = false;
  categorySelectRef.value?.close?.();
}

function onPickPlayRepeat(n: 1 | 2 | 3) {
  if (n === playRepeat.value) return;
  persistSettings({ playRepeat: n });
}

function onPickPauseMs(ms: PauseMsStep) {
  const normalized = normalizePauseMs(ms);
  if (settings.value?.pauseMs === normalized) return;
  persistSettings({ pauseMs: normalized });
}

function onPickReadContent(mode: PhoneticsReadContent) {
  readContent.value = mode;
  try {
    localStorage?.setItem(PHONETICS_READ_CONTENT_KEY, mode);
  } catch {
    /* ignore */
  }
}

function cleanupChart() {
  pauseLeadReading();
  tapPlayGen += 1;
  closeToolbarPopovers();
  stop();
  clearTimers();
}

defineExpose({ cleanupChart });
</script>

<style scoped>
.chart-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.toolbar-backdrop {
  position: fixed;
  inset: 0;
  z-index: 24;
  background: transparent;
}

.chart-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--bg);
  flex-shrink: 0;
  min-width: 0;
}

.ph-hint-bubble {
  margin: 8px 12px 0;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink-2);
  font-size: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
}

.ph-hint-close {
  margin: 0;
  border: none;
  background: transparent;
  color: var(--ink-2);
  font-size: 16px;
  line-height: 1;
}

.ph-hint-close::after {
  border: none;
}

.ph-card-panel {
  flex-shrink: 0;
  padding: 10px 12px 8px;
}

.ph-card {
  position: relative;
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  padding: 0;
  background: var(--surface);
  overflow: hidden;
}

.ph-card-symbol {
  padding: 14px 12px 10px;
  border-bottom: 1px solid var(--line);
}

.ph-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.ph-sym {
  font-size: 26px;
  font-weight: 800;
  line-height: 1.1;
}

.ph-speak-btn {
  margin: 0;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--bg);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}

.ph-speak-btn::after {
  border: none;
}

.ph-speak-icon {
  width: 14px;
  height: 14px;
  background: currentColor;
  color: var(--ink);
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolygon points='11 5 6 9 2 9 2 15 6 15 11 19 11 5'/%3E%3Cpath d='M15.54 8.46a5 5 0 0 1 0 7.07'/%3E%3Cpath d='M19.07 4.93a10 10 0 0 1 0 14.14'/%3E%3C/svg%3E")
    center / contain no-repeat;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolygon points='11 5 6 9 2 9 2 15 6 15 11 19 11 5'/%3E%3Cpath d='M15.54 8.46a5 5 0 0 1 0 7.07'/%3E%3Cpath d='M19.07 4.93a10 10 0 0 1 0 14.14'/%3E%3C/svg%3E")
    center / contain no-repeat;
}

.ph-tag {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  color: var(--ink-2);
}

.ph-ex-card--solo {
  position: relative;
  margin: 0;
  border: none;
  border-radius: 0;
  padding: 12px 12px 14px;
  text-align: center;
  background: var(--bg);
  overflow: hidden;
}

.ph-ex-word {
  font-size: 20px;
  font-weight: 800;
}

.ph-ex-ipa {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink-2);
}

.ph-ex-mean {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: var(--ink);
}

.ph-scroll {
  flex: 1;
  min-height: 0;
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
}

.ph-group-head {
  margin: 8px 0 6px;
}

.ph-group-title {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink);
}

.ph-group-sub {
  font-size: 10px;
  color: var(--ink-2);
  margin-top: 2px;
}

.ph-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 8px;
}

.ph-cell {
  position: relative;
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: var(--radius-sm);
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 700;
}

.ph-cell.selected {
  border-color: var(--ink);
  background: var(--ink);
  color: #fff;
}
</style>
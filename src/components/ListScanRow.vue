<template>
  <view class="swipe-wrapper">
    <view
      class="swipe-underlay"
      :class="underlayClass"
    >
      <text>{{ underlayText }}</text>
    </view>
    <view
      class="scan-row"
      :class="rowClasses"
      :style="rowStyle"
      @touchstart.passive="onTouchStart"
      @touchmove="onTouchMove"
      @touchend="onTouchEnd"
      @touchcancel="onTouchEnd"
      @mousedown.prevent="onMouseDown"
    >
      <!-- 第一层：核心词义行（双列顶部/首行基线对齐 + 右侧固定进度锚点） -->
      <view class="row-head">
        <view class="col-word" @tap.stop="onWordTap">
          <view class="word-line">
            <view class="word-text" :style="{ fontSize: wordFontSize }">
              <template v-if="isActive">
                <template v-for="(syl, idx) in item.syllables" :key="idx">
                  <text
                    v-if="idx > 0"
                    class="syl-dot"
                  >·</text>
                  <text :class="{ 'syl-stress': idx === item.stressIndex }">{{ syl }}</text>
                </template>
              </template>
              <text v-else>{{ item.word }}</text>
            </view>
            <text v-if="isStarred" class="star-mark">★</text>
          </view>
        </view>

        <view
          class="col-mean"
          :class="{ masked: !meanShown }"
          @tap.stop="onMeanTap"
        >
          <text v-if="meanShown" class="mean-text">{{ examText }}</text>
          <text v-else class="mean-mask-label">点击查看</text>
        </view>

        <view class="col-progress">
          <text class="prog-tag" :class="{ 'prog-tag--mastered': pool === 1 }">
            {{ progText }}
          </text>
        </view>
      </view>

      <!-- 第二层：音标行（紧贴单词正下方，组内紧凑） -->
      <view class="ipa-slot" :class="{ 'ipa-slot--hidden': !ipaShown }">
        <view class="ipa-slot-inner">
          <view class="ipa-line" @tap.stop="onWordTap">
            <text class="ipa-item">{{ ipaText }}</text>
            <HumanVoiceBadge
              v-if="humanAttribution"
              :attribution="humanAttribution"
            />
          </view>
        </view>
      </view>

      <!-- 第三层：助记通栏（横跨 100% 列表内容宽度） -->
      <view
        v-if="item.mnemonic"
        class="mnemonic-slot"
        :class="{ 'mnemonic-slot--hidden': !mnemonicShown }"
      >
        <view class="mnemonic-slot-inner">
          <view class="row-mnemonic" @tap.stop>
            <text class="mnemonic-icon">💡</text>
            <text class="mnemonic-label">助记</text>
            <text class="mnemonic-text">{{ item.mnemonic }}</text>
          </view>
        </view>
      </view>

      <!-- 仅当前跟读行展开的额外释义 / 词源 / 词根入口 -->
      <view v-if="showDetailPanel" class="row-detail" @tap.stop>
        <view v-if="exam?.isRareSense" class="detail-exam">
          <view class="detail-exam-head">
            <text class="rare-badge">熟词僻义</text>
          </view>
          <text v-if="exam.commonMeaning" class="rare-common">
            常见义：{{ exam.commonMeaning }}
          </text>
        </view>
        <view v-if="fullMeanings.length" class="detail-full">
          <view v-for="grp in fullMeanings" :key="grp.pos" class="full-row">
            <text class="full-pos">{{ grp.pos }}</text>
            <text class="full-glosses">{{ grp.glosses.join("；") }}</text>
          </view>
        </view>
        <EtymologyFold v-if="item.etymologyNote" :note="item.etymologyNote" />
        <button
          v-if="rootLabel"
          type="button"
          class="root-capsule"
          @tap.stop="emit('root')"
        >
          <text class="root-capsule-dot" />
          <text class="root-capsule-text">{{ rootLabel }}</text>
          <text class="root-capsule-arrow">→</text>
        </button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import EtymologyFold from "@/components/EtymologyFold.vue";
import type { WordItem } from "@/core/types";
import type { HumanAttribution } from "@/adapters/audio/audioManifest";
import HumanVoiceBadge from "@/components/audio/HumanVoiceBadge.vue";
import { calcWordFontSize, progressTag } from "@/utils/listUi";
const props = defineProps<{
  item: WordItem;
  /** 当前全局音标体系对应的展示音标（无「美/英」前缀） */
  ipaText: string;
  index: number;
  isActive: boolean;
  rowPhase: "" | "listen" | "pause";
  ipaShown: boolean;
  meanShown: boolean;
  mnemonicShown: boolean;
  isStarred: boolean;
  pool: number;
  validHits: number;
  /** 当前词实际播放了真人录音时的 CC 署名（显示「真人」微标与署名气泡） */
  humanAttribution?: HumanAttribution | null;
  /** 词根胶囊文案，如「词根：spect（看）· 5 词」 */
  rootLabel?: string;
}>();

const emit = defineEmits<{
  focus: [];
  mean: [];
  master: [];
  star: [];
  root: [];
}>();

const exam = computed(() => props.item.examMeaning);
const examText = computed(() => exam.value?.text || props.item.meaning);
const fullMeanings = computed(() => props.item.fullMeanings ?? []);
/** 翻卡展开区：考纲释义已在首层 col-mean，仅展示额外层级 */
const showDetailPanel = computed(() => {
  if (!props.meanShown || !props.isActive) return false;
  if (exam.value?.isRareSense) return true;
  if (fullMeanings.value.length > 0) return true;
  if (props.item.etymologyNote) return true;
  if (props.rootLabel) return true;
  return false;
});

const THRESHOLD = 64;
const EDGE_GUARD_PX = 28;

const dx = ref(0);
const tracking = ref(false);
const horizontalLocked = ref(false);
const justSwiped = ref(false);
const underlaySide = ref<"" | "left" | "right">("");

const progText = computed(() => progressTag(props.pool, props.validHits));
const wordFontSize = computed(() => calcWordFontSize(props.item.word.length, 19));

const rowClasses = computed(() => ({
  "active-row": props.isActive,
  "phase-listen": props.isActive && props.rowPhase === "listen",
  "phase-pause": props.isActive && props.rowPhase === "pause",
  "starred-row": props.isStarred,
  dragging: horizontalLocked.value && tracking.value,
}));

const rowStyle = computed(() => ({
  transform: `translateX(${dx.value}px)`,
}));

const underlayClass = computed(() => {
  if (underlaySide.value === "left") return "underlay-left";
  if (underlaySide.value === "right") return "underlay-right";
  return "";
});

const underlayText = computed(() => {
  if (underlaySide.value === "left") {
    return dx.value <= -THRESHOLD ? "✓ 松手掌握并补新词" : "✓ 左滑掌握并补新词";
  }
  if (underlaySide.value === "right") {
    const label = props.isStarred ? "取消重点标记" : "★ 标重点 · 展秘诀";
    return dx.value >= THRESHOLD ? `松手${label}` : label;
  }
  return "";
});

let startX = 0;
let startY = 0;
let vibrated = false;

function getClientXY(ev: TouchEvent | MouseEvent) {
  if ("touches" in ev && ev.touches.length > 0) {
    return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
  }
  const me = ev as MouseEvent;
  return { x: me.clientX, y: me.clientY };
}

function onStart(ev: TouchEvent | MouseEvent) {
  const pt = getClientXY(ev);
  if (pt.x < EDGE_GUARD_PX) return;
  startX = pt.x;
  startY = pt.y;
  dx.value = 0;
  tracking.value = true;
  horizontalLocked.value = false;
  underlaySide.value = "";
  vibrated = false;
}

function onMove(ev: TouchEvent | MouseEvent) {
  if (!tracking.value) return;
  const pt = getClientXY(ev);
  const rawDx = pt.x - startX;
  const rawDy = pt.y - startY;

  if (!horizontalLocked.value) {
    if (Math.abs(rawDy) > 10 && Math.abs(rawDy) > Math.abs(rawDx)) {
      tracking.value = false;
      return;
    }
    if (Math.abs(rawDx) > 12 && Math.abs(rawDx) > Math.abs(rawDy) * 1.5) {
      horizontalLocked.value = true;
    } else {
      return;
    }
  }

  if ("cancelable" in ev && ev.cancelable) ev.preventDefault();
  dx.value = Math.max(-135, Math.min(135, rawDx));

  if (dx.value < -12) underlaySide.value = "left";
  else if (dx.value > 12) underlaySide.value = "right";
  else underlaySide.value = "";

  if (Math.abs(dx.value) >= THRESHOLD && !vibrated) {
    vibrated = true;
    if (typeof uni !== "undefined" && typeof uni.vibrateShort === "function") {
      try {
        uni.vibrateShort({ type: "light" });
      } catch {
        /* ignore */
      }
    } else if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(12);
      } catch {
        /* ignore */
      }
    }
  }
}

function onEnd() {
  if (!tracking.value) return;
  const locked = horizontalLocked.value;
  const finalDx = dx.value;
  tracking.value = false;
  horizontalLocked.value = false;

  if (locked) {
    justSwiped.value = true;
    setTimeout(() => {
      justSwiped.value = false;
    }, 80);
  }

  if (locked && finalDx <= -THRESHOLD) {
    dx.value = -999;
    setTimeout(() => {
      dx.value = 0;
      underlaySide.value = "";
      emit("master");
    }, 140);
  } else if (locked && finalDx >= THRESHOLD) {
    dx.value = 0;
    underlaySide.value = "";
    emit("star");
  } else {
    dx.value = 0;
    setTimeout(() => {
      underlaySide.value = "";
    }, 180);
  }
}

function onTouchStart(ev: TouchEvent) {
  onStart(ev);
}

function onTouchMove(ev: TouchEvent) {
  onMove(ev);
}

function onTouchEnd() {
  onEnd();
}

function onMouseDown(ev: MouseEvent) {
  if (ev.button !== 0) return;
  onStart(ev);
  const move = (e: MouseEvent) => onMove(e);
  const up = () => {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
    onEnd();
  };
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", up);
}

function onWordTap() {
  if (justSwiped.value) return;
  emit("focus");
}

function onMeanTap() {
  if (justSwiped.value) return;
  emit("mean");
}
</script>

<style scoped>
.swipe-wrapper {
  position: relative;
  overflow: hidden;
  background: var(--surface);
}

/* 左右各缩进 16px 的极浅发丝线，固定在底部不随横滑移动 */
.swipe-wrapper::after {
  content: "";
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 0;
  height: 1px;
  background: var(--hairline);
  pointer-events: none;
}

.swipe-underlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px;
  font-size: 12px;
  font-weight: 700;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.12s ease;
}

.swipe-underlay.underlay-left {
  background: var(--ink);
  color: #ffffff;
  justify-content: flex-end;
  opacity: 1;
}

.swipe-underlay.underlay-right {
  background: #f2f3f5;
  color: var(--ink);
  justify-content: flex-start;
  opacity: 1;
}

.scan-row {
  position: relative;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  background: var(--surface);
  transition: background-color 0.18s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  touch-action: pan-y;
  will-change: transform;
}

.scan-row.dragging {
  transition: none;
}

.scan-row.active-row {
  background: var(--pause-bg);
  box-shadow: inset 3px 0 0 var(--ink);
}

.scan-row.active-row.phase-listen {
  background: var(--listen-bg);
}

.scan-row.active-row.phase-pause {
  background: var(--pause-bg);
}

/* 第一层：核心词义行，三项首行基线严格对齐 */
.row-head {
  display: flex;
  align-items: baseline;
  column-gap: 6px;
  min-width: 0;
}

.col-word {
  flex: 0 0 40%;
  min-width: 0;
}

.word-line {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}

.word-text {
  font-weight: 700;
  color: var(--ink);
  white-space: nowrap;
  letter-spacing: -0.3px;
  line-height: 1.25;
}

.syl-dot {
  color: #b4b8c0;
  font-weight: 400;
  margin: 0 1px;
}

.syl-stress {
  font-weight: 900;
  color: var(--ink);
}

.star-mark {
  font-size: 14px;
  line-height: 1;
  color: var(--star);
  flex-shrink: 0;
}

.col-mean {
  flex: 1 1 0;
  min-width: 0;
  text-align: left;
  font-size: 14.5px;
  font-weight: 500;
  color: var(--ink);
  line-height: 1.45;
}

.mean-text,
.mean-mask-label {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  animation: mean-fade 0.18s ease;
}

.col-mean.masked {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ink-3);
}

@keyframes mean-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.col-progress {
  flex: 0 0 56px;
  min-width: 56px;
  text-align: right;
  white-space: nowrap;
}

.prog-tag {
  font-size: 12px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
}

.prog-tag--mastered {
  font-size: 10.5px;
}

/* 第二层：音标行，与单词垂直间距 3px，开关关闭时平滑收起 */
.ipa-slot {
  display: grid;
  grid-template-rows: 1fr;
  margin-top: 3px;
  opacity: 1;
  transition: grid-template-rows 0.22s ease, opacity 0.18s ease, margin-top 0.22s ease;
}

.ipa-slot--hidden {
  grid-template-rows: 0fr;
  margin-top: 0;
  opacity: 0;
}

.ipa-slot-inner {
  min-height: 0;
  overflow: hidden;
}

.ipa-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 17px;
}

.ipa-item {
  font-size: 13px;
  font-weight: 400;
  color: var(--ink-3);
  line-height: 1.3;
}

/* 第三层：助记通栏，浅灰圆角底色块，开关关闭时平滑收起 */
.mnemonic-slot {
  display: grid;
  grid-template-rows: 1fr;
  margin-top: 9px;
  opacity: 1;
  transition: grid-template-rows 0.22s ease, opacity 0.18s ease, margin-top 0.22s ease;
}

.mnemonic-slot--hidden {
  grid-template-rows: 0fr;
  margin-top: 0;
  opacity: 0;
}

.mnemonic-slot-inner {
  min-height: 0;
  overflow: hidden;
}

.row-mnemonic {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--list-mnemonic-bg);
}

.mnemonic-icon {
  font-size: 11px;
  line-height: 1.45;
  flex-shrink: 0;
}

.mnemonic-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-2);
  line-height: 1.45;
  flex-shrink: 0;
}

.mnemonic-text {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  color: var(--ink-2);
  line-height: 1.45;
  word-break: break-word;
}

.row-detail {
  margin: 8px 0 0;
  padding: 9px 10px;
  border: 1px solid var(--hairline);
  border-radius: var(--radius-sm);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.detail-exam {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.detail-exam-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.rare-badge {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.4px;
  padding: 2px 5px;
  border-radius: 3px;
  background: var(--ink);
  color: var(--surface);
  flex-shrink: 0;
}

.rare-common {
  font-size: 10px;
  color: var(--ink-2);
  line-height: 1.4;
}

.detail-full {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 6px;
  border-top: 1px solid var(--line-soft);
}

.full-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.full-pos {
  width: 34px;
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 800;
  color: var(--ink-2);
  line-height: 1.5;
}

.full-glosses {
  flex: 1;
  font-size: 11px;
  color: var(--ink-2);
  line-height: 1.5;
}

.root-capsule {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin: 0;
  padding: 5px 10px;
  border: 1px solid var(--ink);
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
}

.root-capsule::after {
  border: none;
}

.root-capsule-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--ink);
}

.root-capsule-arrow {
  font-size: 10px;
  color: var(--ink-2);
}
</style>

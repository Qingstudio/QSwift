<template>
  <view class="rank-card tier-card">
    <view class="card-head">
      <text class="card-caption">段位与升星晋级</text>
      <text class="tier-range">{{ tierRangeLabel }}</text>
    </view>

    <text class="tier-title">{{ rank.label }}</text>

    <view class="star-track">
      <view
        class="star-fill"
        :style="{ width: rank.starProgressPercent + '%' }"
      />
    </view>

    <view class="tier-metrics">
      <text class="metric">距下一星还差 {{ rank.wordsToNextStar }} 词</text>
      <text class="metric metric-right">{{ nextTierLabel }}</text>
    </view>

    <view class="card-divider" />

    <view
      class="retention-row"
      :class="{ actionable: spotCheckDue > 0 }"
      :role="spotCheckDue > 0 ? 'button' : undefined"
      @tap="onRetentionTap"
    >
      <view class="retention-left">
        <AppIcon
          :name="spotCheckDue > 0 ? 'shield-alert' : 'shield-check'"
          :size="16"
        />
        <text class="retention-text">{{ retentionLabel }}</text>
      </view>
      <AppIcon
        v-if="spotCheckDue > 0"
        name="chevron"
        :size="15"
        class="retention-arrow"
      />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import AppIcon from "@/components/AppIcon.vue";
import type { RankState } from "@/utils/rankCalculator";

const props = defineProps<{
  rank: RankState;
  spotCheckDue: number;
}>();

const emit = defineEmits<{
  spotCheck: [];
}>();

const tierRangeLabel = computed(() => {
  const { tier } = props.rank;
  if (tier.max === null) {
    return `${tier.min} 词以上`;
  }
  return `${tier.min} – ${tier.max} 词`;
});

const nextTierLabel = computed(() => {
  if (!props.rank.nextTier || props.rank.wordsToNextTier === null) {
    return "已达最高段位";
  }
  return `距${props.rank.nextTier.name}还差 ${props.rank.wordsToNextTier} 词`;
});

const retentionLabel = computed(() =>
  props.spotCheckDue > 0
    ? `待保级抽检 (${props.spotCheckDue} 词)`
    : "段位稳固 · 保级正常"
);

function onRetentionTap() {
  if (props.spotCheckDue > 0) {
    emit("spotCheck");
  }
}
</script>

<style scoped>
.rank-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 17px 18px 16px;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.card-caption {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink);
  line-height: 1.3;
}

.tier-range {
  font-size: 11px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.tier-title {
  display: block;
  margin-top: 12px;
  font-size: 26px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: -0.4px;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.star-track {
  margin-top: 14px;
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: var(--surface-muted);
  overflow: hidden;
}

.star-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
  transition: width 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}

.tier-metrics {
  margin-top: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.metric {
  font-size: 12px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}

.metric-right {
  text-align: right;
}

.card-divider {
  margin-top: 14px;
  height: 1px;
  background: var(--line-soft);
}

.retention-row {
  padding-top: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: var(--ink-3);
}

.retention-row.actionable {
  color: var(--ink);
  cursor: pointer;
}

.retention-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.retention-text {
  font-size: 13px;
  font-weight: 600;
  color: inherit;
}

.retention-arrow {
  color: var(--ink-2);
}
</style>

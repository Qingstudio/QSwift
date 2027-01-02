<template>
  <view class="rank-card asset-card">
    <text class="card-caption">全局已掌握词汇资产</text>
    <view class="asset-number-row">
      <text class="asset-number">{{ loading ? "—" : count }}</text>
      <text class="asset-unit">词</text>
    </view>
    <text class="asset-sub">跨词库按词目去重 · 验收掌握词汇量</text>
    <text v-if="!loading && (manualCount ?? 0) > 0" class="asset-manual">
      另有扫读标记 {{ manualCount }} 词（不计入段位）
    </text>
  </view>
</template>

<script setup lang="ts">
defineProps<{
  count: number;
  /** 列表左滑手动标记、未经验收的去重词数 */
  manualCount?: number;
  loading?: boolean;
}>();
</script>

<style scoped>
.rank-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 17px 18px 16px;
}

.card-caption {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink);
  line-height: 1.3;
}

.asset-card {
  display: flex;
  flex-direction: column;
}

.asset-number-row {
  margin: 10px 0 8px;
  display: flex;
  align-items: baseline;
  gap: 7px;
  font-variant-numeric: tabular-nums;
}

.asset-number {
  font-size: 52px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -1.4px;
  color: var(--ink);
}

.asset-unit {
  font-size: 16px;
  font-weight: 600;
  color: var(--ink-2);
}

.asset-sub {
  font-size: 12px;
  line-height: 1.4;
  color: var(--ink-3);
}

.asset-manual {
  margin-top: 4px;
  font-size: 11px;
  line-height: 1.4;
  color: var(--ink-3);
}
</style>

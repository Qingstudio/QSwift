<template>
  <view class="rank-card board-card">
    <view class="card-head">
      <view class="card-title-wrap">
        <text class="card-caption">词汇量天梯榜</text>
        <text v-if="demo" class="demo-badge">本地示例</text>
      </view>
      <text class="card-meta">按验收词汇量</text>
    </view>

    <view v-if="loading" class="loading-row">正在生成示例榜单…</view>
    <view v-else class="board-list">
      <view
        v-for="row in rows"
        :key="row.id"
        class="board-row"
        :class="{ current: row.isCurrentUser }"
      >
        <text class="board-rank">{{ rankLabel(row.rank) }}</text>
        <view class="board-user">
          <text class="board-name">{{ row.nickname }}</text>
          <text v-if="row.isCurrentUser" class="board-you">当前</text>
        </view>
        <text class="board-tier">{{ row.tierName }}</text>
        <text class="board-count">{{ row.totalWords }} 词</text>
      </view>
    </view>
    <text v-if="demo && !loading" class="demo-footnote">
      榜单为本地演示数据，其他用户均为虚构示例，非真实排名
    </text>
  </view>
</template>

<script setup lang="ts">
import type { LeaderboardRow } from "@/adapters/leaderboard";

withDefaults(
  defineProps<{
    rows: LeaderboardRow[];
    loading: boolean;
    /** 当前榜单是否为本地虚构示例（接真实榜单后置 false） */
    demo?: boolean;
  }>(),
  { demo: true }
);

function rankLabel(rank: number): string {
  return String(rank).padStart(2, "0");
}
</script>

<style scoped>
.rank-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 17px 18px 10px;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 8px;
}

.card-caption {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink);
  line-height: 1.3;
}

.card-title-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.demo-badge {
  flex-shrink: 0;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.6px;
  padding: 3px 6px;
  border-radius: 5px;
  color: var(--ink-2);
  background: var(--surface-muted);
  border: 1px solid var(--line);
}

.card-meta {
  font-size: 11px;
  color: var(--ink-3);
  flex-shrink: 0;
}

.demo-footnote {
  display: block;
  padding: 8px 6px 2px;
  font-size: 10px;
  line-height: 1.5;
  color: var(--ink-3);
}

.loading-row {
  padding: 12px 0 14px;
  font-size: 12px;
  color: var(--ink-3);
}

.board-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.board-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 6px;
  border-radius: 10px;
  border-left: 2px solid transparent;
}

.board-row.current {
  background: var(--surface-muted);
  border-left-color: var(--ink);
}

.board-rank {
  width: 20px;
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}

.board-user {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
}

.board-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.board-you {
  flex-shrink: 0;
  font-size: 9px;
  font-weight: 700;
  line-height: 1.2;
  padding: 2px 5px;
  border-radius: 4px;
  background: var(--ink);
  color: var(--surface);
}

.board-tier {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-2);
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: 999px;
  white-space: nowrap;
}

.board-count {
  width: 50px;
  flex-shrink: 0;
  text-align: right;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>

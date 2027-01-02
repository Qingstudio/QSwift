<template>
  <view class="mastery-bar">
    <view class="mb-track">
      <view
        class="mb-seg mb-seg--mastered"
        :style="{ width: masteredPct + '%' }"
      />
      <view
        class="mb-seg mb-seg--consolidate"
        :style="{ width: consolidatePct + '%' }"
      />
      <view
        class="mb-seg mb-seg--fresh"
        :style="{ width: freshPct + '%' }"
      />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  mastered: number;
  consolidate: number;
  fresh: number;
}>();

const total = computed(() =>
  Math.max(1, props.mastered + props.consolidate + props.fresh)
);

/** 三桶互斥且之和 = 组内词数，按占比平分轨道；全 0 时轨道保持空态 */
const masteredPct = computed(() => (props.mastered / total.value) * 100);
const consolidatePct = computed(
  () => (props.consolidate / total.value) * 100
);
const freshPct = computed(() => (props.fresh / total.value) * 100);
</script>

<style scoped>
.mb-track {
  display: flex;
  height: 10px;
  border-radius: 999px;
  background: var(--surface-muted);
  overflow: hidden;
}

.mb-seg {
  height: 100%;
  transition: width 0.3s ease;
}

/* 数据层配色（仅数据可视化用色）：绿=已掌握 · 黑=跨轮巩固 · 灰=仍需初记；
   与下方三行明细的圆点一一对应，颜色不承载唯一信息 */
.mb-seg--mastered {
  background: var(--hit-border);
}

.mb-seg--consolidate {
  background: var(--ink);
}

.mb-seg--fresh {
  background: var(--ink-3);
}
</style>

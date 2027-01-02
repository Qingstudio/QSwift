<template>
  <view class="cat-anchor" :class="{ 'cat-anchor--open': open }">
    <button type="button" class="cat-trigger" @tap="toggleOpen">
      <text class="cat-trigger-label">{{ triggerLabel }}</text>
      <text class="cat-chevron" aria-hidden="true">▾</text>
    </button>
    <view v-if="open" class="cat-menu" @tap.stop>
      <button
        v-for="opt in options"
        :key="opt.key"
        type="button"
        class="cat-item"
        :class="{ active: modelValue === opt.key }"
        @tap="pick(opt.key)"
      >
        {{ opt.label }} ({{ opt.count }})
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  PHONETICS_CHART_FILTERS,
  chartFilterOptionCount,
  type PhoneticsChartCategoryKey,
} from "@/data/phonicsData";

const props = defineProps<{
  modelValue: PhoneticsChartCategoryKey;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: PhoneticsChartCategoryKey];
  pick: [value: PhoneticsChartCategoryKey];
  "menu-open-change": [open: boolean];
}>();

const open = ref(false);

function setOpen(next: boolean) {
  open.value = next;
  emit("menu-open-change", next);
}

const options = computed(() => {
  const all = {
    key: "all" as const,
    label: "全部",
    count: chartFilterOptionCount("all"),
  };
  const rest = PHONETICS_CHART_FILTERS.map((f) => ({
    key: f.id,
    label: f.label,
    count: chartFilterOptionCount(f.id),
  }));
  return [all, ...rest];
});

const triggerLabel = computed(() => {
  const opt = options.value.find((o) => o.key === props.modelValue);
  if (!opt) return "全部";
  return `${opt.label} (${opt.count})`;
});

watch(
  () => props.modelValue,
  () => {
    setOpen(false);
  }
);

function toggleOpen() {
  setOpen(!open.value);
}

function pick(key: PhoneticsChartCategoryKey) {
  setOpen(false);
  if (key === props.modelValue) return;
  emit("update:modelValue", key);
  emit("pick", key);
}

defineExpose({
  close: () => {
    setOpen(false);
  },
});
</script>

<style scoped>
.cat-anchor {
  position: relative;
  flex: 1;
  min-width: 0;
  max-width: calc(100% - 132px);
}

.cat-anchor--open {
  z-index: 26;
}

.cat-trigger {
  margin: 0;
  width: 100%;
  max-width: 100%;
  height: 34px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.2;
}

.cat-trigger::after {
  border: none;
}

.cat-trigger-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1;
  text-align: left;
}

.cat-chevron {
  flex-shrink: 0;
  font-size: 10px;
  color: var(--ink-2);
}

.cat-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  min-width: 200px;
  max-width: min(280px, calc(100vw - 24px));
  padding: 6px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
}

.cat-item {
  margin: 0;
  width: 100%;
  padding: 10px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.3;
}

.cat-item::after {
  border: none;
}

.cat-item.active {
  background: #f3f4f6;
  color: var(--ink);
}

.cat-item + .cat-item {
  margin-top: 2px;
}
</style>
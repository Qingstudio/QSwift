<template>
  <view class="bottom-tab-bar" role="tablist">
    <view
      v-for="tab in tabs"
      :key="tab.id"
      class="tab-item"
      :class="{ active: tab.id === modelValue }"
      role="tab"
      :aria-selected="tab.id === modelValue"
      :aria-label="tab.label"
      :tabindex="tab.id === modelValue ? 0 : -1"
      @tap="onSelect(tab.id)"
      @keydown="onTabKeydown($event, tab.id)"
    >
      <AppIcon :name="tab.icon" :size="20" />
      <text class="tab-label">{{ tab.label }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import AppIcon from "@/components/AppIcon.vue";

type TabId = "learn" | "rank";

const props = defineProps<{
  modelValue: TabId;
}>();

const emit = defineEmits<{
  change: [tab: TabId];
}>();

const tabs: { id: TabId; label: string; icon: "learn" | "rank" }[] = [
  { id: "learn", label: "学习", icon: "learn" },
  { id: "rank", label: "段位", icon: "rank" },
];

function onSelect(tab: TabId) {
  if (tab === props.modelValue) {
    return;
  }
  emit("change", tab);
}

/** tabs 键盘模式：Enter/Space 选中，左右方向键在两个 Tab 间移动 */
function onTabKeydown(e: KeyboardEvent, id: TabId) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    onSelect(id);
    return;
  }
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    const order: TabId[] = ["learn", "rank"];
    const idx = order.indexOf(id);
    const next =
      e.key === "ArrowRight"
        ? order[(idx + 1) % order.length]
        : order[(idx - 1 + order.length) % order.length];
    onSelect(next);
    const root = (e.currentTarget as HTMLElement | null)?.parentElement;
    const nodes = root?.querySelectorAll<HTMLElement>('[role="tab"]');
    const nextIndex = order.indexOf(next);
    nodes?.[nextIndex]?.focus();
  }
}
</script>

<style scoped>
.bottom-tab-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  display: flex;
  align-items: stretch;
  gap: 8px;
  padding: 6px 16px calc(6px + env(safe-area-inset-bottom));
  background: var(--surface);
  background: color-mix(in srgb, var(--surface) 78%, transparent);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  backdrop-filter: blur(18px) saturate(140%);
  border-top: 1px solid var(--line-soft);
}

.tab-item {
  flex: 1 1 0;
  min-height: 46px;
  border-radius: 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  color: var(--ink-3);
  transition: color 0.18s ease, background-color 0.18s ease;
}

.tab-item.active {
  color: var(--accent);
  background: var(--surface-muted);
}

.tab-item:active {
  opacity: 0.8;
}

.tab-label {
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.4px;
}

.tab-item.active .tab-label {
  font-weight: 800;
}
</style>

<template>
  <view v-if="note" class="ety-fold" @tap.stop>
    <button type="button" class="ety-toggle" @tap.stop="toggle">
      <text class="ety-title">词源典故</text>
      <text class="ety-arrow" :class="{ open }">{{ open ? "▾" : "▸" }}</text>
    </button>
    <view class="ety-body" :class="{ open }">
      <view class="ety-body-inner">
        <text class="ety-text">{{ note }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";

defineProps<{
  note: string;
}>();

const open = ref(false);

function toggle() {
  open.value = !open.value;
}
</script>

<style scoped>
.ety-fold {
  margin-top: 6px;
}

.ety-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 3px 0;
  background: transparent;
  border: none;
  line-height: 1.2;
}

.ety-toggle::after {
  border: none;
}

.ety-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-2);
  letter-spacing: 0.2px;
}

.ety-arrow {
  font-size: 10px;
  color: var(--ink-3);
  transition: transform 0.18s ease;
}

.ety-arrow.open {
  transform: rotate(0deg);
}

.ety-body {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.22s ease, opacity 0.18s ease;
}

.ety-body.open {
  grid-template-rows: 1fr;
  opacity: 1;
}

.ety-body-inner {
  overflow: hidden;
}

.ety-text {
  display: block;
  padding: 4px 8px 2px;
  border-left: 2px solid var(--line);
  font-size: 11px;
  line-height: 1.5;
  color: var(--ink-2);
}
</style>

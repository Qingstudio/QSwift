<template>
  <view class="hv-wrap" @tap.stop="toggle">
    <text class="hv-badge">真人</text>
    <view v-if="open" class="hv-pop" @tap.stop>
      <text class="hv-pop-line">录音者：{{ attribution.speaker }}</text>
      <text class="hv-pop-line">录音来源：Wikimedia Commons · {{ attribution.sourceFile }}</text>
      <text class="hv-pop-line">协议：{{ attribution.license }}</text>
      <text class="hv-pop-note">点击微标收起</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { HumanAttribution } from "@/adapters/audio/audioManifest";

defineProps<{
  attribution: HumanAttribution;
}>();

const open = ref(false);

function toggle() {
  open.value = !open.value;
}
</script>

<style scoped>
.hv-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  margin-left: 6px;
}

.hv-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border: 1px solid #d1d5db;
  border-radius: 999px;
  font-size: 10px;
  line-height: 1.4;
  color: #4b5563;
  background: #fafafa;
  letter-spacing: 0.02em;
}

.hv-pop {
  position: absolute;
  left: 0;
  bottom: calc(100% + 6px);
  z-index: 30;
  min-width: 190px;
  max-width: 260px;
  padding: 8px 10px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #ffffff;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.hv-pop-line {
  font-size: 11px;
  line-height: 1.4;
  color: #374151;
  word-break: break-all;
}

.hv-pop-note {
  font-size: 10px;
  color: #9ca3af;
  margin-top: 2px;
}
</style>

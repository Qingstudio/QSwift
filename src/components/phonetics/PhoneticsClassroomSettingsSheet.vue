<template>
  <view v-if="open" class="rhythm-sheet-root" @tap="emit('close')">
    <view class="rhythm-sheet-panel" @tap.stop>
      <view class="rhythm-sheet-head">
        <text class="rhythm-sheet-title">音标课堂设置</text>
        <button type="button" class="rhythm-sheet-close" @tap="emit('close')">完成</button>
      </view>

      <view class="pass-card">
        <view class="pass-card-copy">
          <text class="pass-card-title">音标通关状态</text>
          <text class="pass-card-sub">
            开启后首页显示「音标已通关」，关闭可重新检验
          </text>
        </view>
        <CapsuleToggleSwitch
          :model-value="phoneticsPassed"
          aria-label="音标通关状态"
          @update:model-value="onPassToggle"
        />
      </view>

      <text class="rhythm-hint">
        音标表领读、间隔与朗读内容在「音标表」顶栏领读旁调整；切换到「通关检验」后，点右上角齿轮可配置答对自动下一题等。
      </text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import CapsuleToggleSwitch from "@/components/CapsuleToggleSwitch.vue";
import { updateSettings } from "@/core/settings";
import { initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";

defineProps<{ open: boolean }>();

const emit = defineEmits<{ close: [] }>();

const phoneticsPassed = computed(
  () => storageRoot.value?.settings.phoneticsPassed === true
);

function onPassToggle(next: boolean) {
  if (next === phoneticsPassed.value) return;

  if (next) {
    const root = initAppStorage();
    saveAppStorageRoot(updateSettings(root, { phoneticsPassed: true }, Date.now()));
    return;
  }

  uni.showModal({
    title: "关闭通关状态",
    content: "将清除首页「音标已通关」标记，便于重新进入检验。",
    confirmText: "确认关闭",
    success: (res) => {
      if (!res.confirm) return;
      const root = initAppStorage();
      saveAppStorageRoot(updateSettings(root, { phoneticsPassed: false }, Date.now()));
    },
  });
}
</script>

<style scoped>
.rhythm-sheet-root {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.rhythm-sheet-panel {
  width: 100%;
  max-width: 420px;
  background: var(--surface);
  border-radius: 16px 16px 0 0;
  padding: 14px 16px calc(18px + env(safe-area-inset-bottom));
  box-sizing: border-box;
}

.rhythm-sheet-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.rhythm-sheet-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.rhythm-sheet-close {
  border: none;
  background: transparent;
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  padding: 4px 0;
}

.rhythm-sheet-close::after {
  border: none;
}

.rhythm-sec-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-2);
  letter-spacing: 0.4px;
  margin: 10px 0 8px;
}

.rhythm-hint {
  display: block;
  margin-top: 12px;
  font-size: 11px;
  line-height: 1.45;
  color: var(--ink-2);
}

.pass-card {
  margin-top: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid #e5e5e7;
  background: var(--surface);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.pass-card-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pass-card-title {
  font-size: 14px;
  font-weight: 700;
  color: #111111;
}

.pass-card-sub {
  font-size: 12px;
  line-height: 1.4;
  color: #6b7280;
}
</style>
<template>
  <view class="op-row">
    <view class="op-row-main">
      <view class="op-row-head">
        <text class="op-row-title">{{ title }}</text>
        <text v-if="builtin" class="op-tag">已内置</text>
        <text v-else-if="isInstalled && !outdated" class="op-tag">已离线</text>
        <text v-else-if="isInstalled && outdated" class="op-tag op-tag--warn">可更新</text>
      </view>
      <text class="op-row-sub">{{ subtitle }}</text>
      <view v-if="active" class="op-progress-wrap">
        <view class="op-progress-track">
          <view
            class="op-progress-bar"
            :style="{ width: progressWidth }"
          />
        </view>
        <text class="op-row-sub">{{ progressText }}</text>
      </view>
      <text v-else-if="failed" class="op-error">{{ install!.error || "下载失败，请重试" }}</text>
    </view>

    <view v-if="!builtin" class="op-row-actions">
      <template v-if="active">
        <button type="button" class="op-btn subtle" @tap="emit('cancel')">取消</button>
      </template>
      <template v-else-if="isInstalled && !outdated">
        <button type="button" class="op-btn subtle" @tap="emit('remove')">删除缓存</button>
      </template>
      <template v-else>
        <button type="button" class="op-btn" @tap="emit('download')">
          {{ failed ? "重试" : outdated ? "更新" : "下载" }}
        </button>
        <button
          v-if="isInstalled && outdated"
          type="button"
          class="op-btn subtle"
          @tap="emit('remove')"
        >
          删除
        </button>
      </template>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { PackInstallState } from "@/adapters/audio/offlineManager";
import { installProgressText } from "@/utils/audioOfflineUi";

const props = defineProps<{
  title: string;
  subtitle: string;
  installed: boolean;
  outdated: boolean;
  /** 已随首包内置：显示「已内置」标签，不显示下载/删除按钮 */
  builtin?: boolean;
  install: PackInstallState | null;
}>();

const emit = defineEmits<{
  download: [];
  cancel: [];
  remove: [];
}>();

const active = computed(
  () =>
    !!props.install &&
    (props.install.phase === "fetching" ||
      props.install.phase === "extracting" ||
      props.install.phase === "saving")
);

const failed = computed(() => props.install?.phase === "error");

const isInstalled = computed(() => props.installed);

const progressWidth = computed(() => {
  const p = props.install?.progress ?? 0;
  if (p < 0) return "35%";
  return `${Math.max(2, Math.min(100, p))}%`;
});

const progressText = computed(() =>
  installProgressText(props.install?.phase ?? "idle", props.install?.progress ?? 0)
);
</script>

<style scoped>
.op-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line-soft, #f0f0f0);
}

.op-row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.op-row-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.op-row-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink, #111111);
}

.op-tag {
  font-size: 10px;
  line-height: 1.4;
  padding: 0 5px;
  border-radius: 999px;
  border: 1px solid var(--ink, #111111);
  color: var(--ink, #111111);
}

.op-tag--warn {
  border-color: #9ca3af;
  color: #6b7280;
}

.op-row-sub {
  font-size: 11px;
  color: var(--ink-2, #6b7280);
  line-height: 1.4;
}

.op-progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 2px;
}

.op-progress-track {
  height: 3px;
  border-radius: 999px;
  background: #ececec;
  overflow: hidden;
}

.op-progress-bar {
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
  transition: width 160ms ease;
}

.op-error {
  font-size: 11px;
  color: #b91c1c;
  line-height: 1.4;
}

.op-row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.op-btn {
  margin: 0;
  padding: 5px 10px;
  border: 1px solid var(--accent);
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 11px;
  line-height: 1.4;
  white-space: nowrap;
}

.op-btn::after {
  border: none;
}

.op-btn.subtle {
  background: transparent;
  color: #4b5563;
  border-color: #d1d5db;
}
</style>

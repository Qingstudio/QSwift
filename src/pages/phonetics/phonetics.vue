<template>
  <DeviceShell>
    <view class="screen-phonetics">
      <view class="topbar ph-topbar">
        <NavHomeIconButton @tap="goHome" />
        <PhoneticsSegmentControl v-model="tab" embedded />
        <SettingsGearButton @tap="onTopSettingsTap" />
      </view>

      <PhoneticsClassroomSettingsSheet
        :open="classroomSettingsOpen"
        @close="classroomSettingsOpen = false"
      />

      <PhoneticsChartPane
        v-show="tab === 'chart'"
        ref="chartRef"
        :accent="accent"
      />

      <PhoneticsQuizPane
        v-show="tab === 'quiz'"
        ref="quizRef"
        :accent="accent"
        :active="tab === 'quiz'"
        @quiz-complete="onQuizComplete"
      />
    </view>
  </DeviceShell>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { storageRoot } from "@/state/appStorage";
import { onHide, onShow, onUnload } from "@dcloudio/uni-app";
import DeviceShell from "@/components/DeviceShell.vue";
import NavHomeIconButton from "@/components/NavHomeIconButton.vue";
import SettingsGearButton from "@/components/SettingsGearButton.vue";
import PhoneticsSegmentControl from "@/components/phonetics/PhoneticsSegmentControl.vue";
import PhoneticsClassroomSettingsSheet from "@/components/phonetics/PhoneticsClassroomSettingsSheet.vue";
import PhoneticsChartPane from "@/components/phonetics/PhoneticsChartPane.vue";
import PhoneticsQuizPane from "@/components/phonetics/PhoneticsQuizPane.vue";
import { updateSettings } from "@/core/settings";
import { initAppStorage, saveAppStorageRoot } from "@/state/appStorage";
import {
  phoneticSystemFromSettings,
  type PhoneticSystem,
} from "@/utils/pronunciation";

const tab = ref<"chart" | "quiz">("chart");
const classroomSettingsOpen = ref(false);
const accent = ref<PhoneticSystem>("us");
const chartRef = ref<InstanceType<typeof PhoneticsChartPane> | null>(null);
const quizRef = ref<InstanceType<typeof PhoneticsQuizPane> | null>(null);

function onTopSettingsTap() {
  if (tab.value === "quiz") {
    quizRef.value?.openSettings?.();
    return;
  }
  classroomSettingsOpen.value = true;
}

function syncAccentFromStorage() {
  const root = initAppStorage();
  accent.value = phoneticSystemFromSettings(root.settings);
}

function watchStorageAccent() {
  accent.value = phoneticSystemFromSettings(initAppStorage().settings);
}

function cleanup() {
  chartRef.value?.cleanupChart?.();
}

function goHome() {
  cleanup();
  uni.redirectTo({ url: "/pages/index/index" });
}

function onQuizComplete(finishedFullDeck: boolean) {
  if (!finishedFullDeck) return;
  const now = Date.now();
  const root = initAppStorage();
  if (root.settings.phoneticsPassed) return;
  saveAppStorageRoot(updateSettings(root, { phoneticsPassed: true }, now));
}

watch(
  () => storageRoot.value?.settings.phoneticSystem,
  () => watchStorageAccent()
);

onMounted(() => {
  initAppStorage();
  syncAccentFromStorage();
});

onShow(() => {
  syncAccentFromStorage();
});

onHide(cleanup);
onUnload(cleanup);
</script>

<style scoped>
.screen-phonetics {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: var(--bg);
}

.ph-topbar {
  height: 48px;
  padding: 0 16px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-shrink: 0;
  background: var(--surface);
}
</style>
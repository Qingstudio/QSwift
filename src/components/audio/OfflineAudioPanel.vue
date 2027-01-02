<template>
  <view class="op-panel">
    <view class="op-hint op-hint--box">
      100 词闪电包与四六级美/英音统一包已随首包内置，离线即用、无需下载。
      真人增强包为可选增强，需配置下方镜像地址后下载。
    </view>

    <view v-if="offlineState.status !== 'ready'" class="op-hint">
      {{ statusText }}
    </view>

    <template v-else>
      <view class="op-summary-row">
        <text class="op-summary">{{ installedSummary }}</text>
        <button type="button" class="op-link" @tap="onRefresh">刷新清单</button>
      </view>
      <view v-for="group in groups" :key="group.packId" class="op-group">
        <text class="op-group-title">{{ group.deckName }}</text>
        <OfflinePackRow
          v-for="row in group.rows"
          :key="row.key"
          :title="row.title"
          :subtitle="row.subtitle"
          :installed="row.installed"
          :outdated="row.outdated"
          :builtin="row.builtin"
          :install="row.install"
          @download="onDownload(row.pack)"
          @cancel="onCancel(row.key)"
          @remove="onRemove(row.key)"
        />
      </view>
      <text class="op-hint">
        真人录音来自 Wikimedia Commons / Lingua Libre 母语者贡献（CC BY-SA 4.0 等开源协议），
        播放时以「真人」微标展示录音者署名。
      </text>
    </template>

    <view class="op-field">
      <text class="op-field-label">可选增强包镜像地址（高级 · GitHub Releases / Cloudflare R2）</text>
      <view class="op-field-row">
        <input
          v-model="baseInput"
          class="op-input"
          type="text"
          confirm-type="done"
          placeholder="https://pub-xxxx.r2.dev/audio"
          @blur="onSaveBase(false)"
          @confirm="onSaveBase(true)"
        />
        <button type="button" class="op-mini-btn" @tap="onSaveBase(true)">刷新</button>
      </view>
      <text class="op-hint">
        仅用于下载真人增强包等可选内容；不配置不影响四六级美/英音发音。
      </text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import OfflinePackRow from "./OfflinePackRow.vue";
import { allocatePackGroups } from "@/utils/audioOfflineUiGroup";
import {
  cancelInstall,
  ensureManifestLoaded,
  installPack,
  offlineManifest,
  offlineState,
  packKeyOf,
  preloadAudioManifest,
  removePack,
} from "@/adapters/audio/offlineManager";
import type { ManifestPack } from "@/adapters/audio/audioManifest";
import type { PackInstallState } from "@/adapters/audio/offlineManager";
import type { InstalledPackMeta } from "@/adapters/audio/offlineMeta";
import { listDecks } from "@/adapters/deck/loadDeck";
import {
  audioBaseUrlFromSettings,
  audioModeFromSettings,
  normalizeAudioBaseUrl,
} from "@/utils/audioMode";
import { phoneticSystemFromSettings } from "@/utils/pronunciation";
import { updateSettings } from "@/core/settings";
import { initAppStorage, saveAppStorageRoot } from "@/state/appStorage";
import { describeManifestStatus, formatMegabytes } from "@/utils/audioOfflineUi";

interface PanelRow {
  key: string;
  pack: ManifestPack;
  title: string;
  subtitle: string;
  installed: boolean;
  outdated: boolean;
  builtin: boolean;
  install: PackInstallState | null;
}

interface PanelGroup {
  packId: string;
  deckName: string;
  rows: PanelRow[];
}

const baseInput = ref("");

onMounted(() => {
  try {
    baseInput.value = audioBaseUrlFromSettings(initAppStorage().settings);
  } catch {
    baseInput.value = "";
  }
  preloadAudioManifest();
});

const statusText = computed(() =>
  describeManifestStatus(offlineState.status, offlineState.error)
);

const installedSummary = computed(() => {
  const list = Object.values(offlineState.installed);
  const bytes = list.reduce((sum, m) => sum + (m.byteSize || 0), 0);
  return `已离线 ${list.length} 个包 · ${formatMegabytes(bytes)}`;
});

const groups = computed<PanelGroup[]>(() => {
  const manifest = offlineManifest.value;
  if (!manifest) return [];
  const decks = listDecks();
  const deckOrder = new Map(decks.map((d, i) => [d.id, i]));
  const deckName = new Map(decks.map((d) => [d.id, d.name]));
  let accent: "us" | "uk" = "us";
  let mode: "unified" | "human_first" = "unified";
  try {
    const settings = initAppStorage().settings;
    accent = phoneticSystemFromSettings(settings);
    mode = audioModeFromSettings(settings);
  } catch {
    /* 默认值 */
  }
  return allocatePackGroups({
    packs: manifest.packs,
    installed: offlineState.installed,
    installs: offlineState.installs,
    deckOrder,
    deckName,
    preferredAccent: accent,
    mode,
  });
});

function onSaveBase(refresh: boolean): void {
  const normalized = normalizeAudioBaseUrl(baseInput.value);
  const previous = offlineState.baseUrl;
  baseInput.value = normalized;
  try {
    const root = initAppStorage();
    if ((root.settings.audioBaseUrl ?? "") !== normalized) {
      saveAppStorageRoot(updateSettings(root, { audioBaseUrl: normalized }, Date.now()));
    }
  } catch {
    /* 存储不可用时仍然尝试拉取 */
  }
  // 「刷新」或地址变化才强制重拉；仅失焦保存时复用已有在途请求
  void ensureManifestLoaded({ baseUrl: normalized, force: refresh || normalized !== previous });
}

function onRefresh(): void {
  void ensureManifestLoaded({ force: true });
}

function onDownload(pack: ManifestPack): void {
  void installPack(pack, { baseUrl: offlineState.baseUrl });
}

function onCancel(key: string): void {
  cancelInstall(key);
}

function onRemove(key: string): void {
  void removePack(key);
}
</script>

<style scoped>
.op-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.op-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.op-field-label {
  font-size: 11px;
  color: var(--ink-2, #6b7280);
}

.op-field-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.op-input {
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  border: 1px solid var(--line, #e5e7eb);
  border-radius: 8px;
  padding: 7px 9px;
  font-size: 12px;
  color: var(--ink, #111111);
  background: var(--bg, #ffffff);
}

.op-mini-btn {
  margin: 0;
  padding: 6px 10px;
  border: 1px solid var(--accent);
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 11px;
  line-height: 1.4;
  white-space: nowrap;
}

.op-mini-btn::after {
  border: none;
}

.op-hint {
  font-size: 11px;
  line-height: 1.45;
  color: var(--ink-2, #6b7280);
  margin: 0;
}

.op-hint--box {
  border: 1px solid var(--line, #e5e7eb);
  border-radius: 8px;
  padding: 8px 10px;
  background: var(--bg, #ffffff);
}

.op-summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.op-summary {
  font-size: 11px;
  color: var(--ink-2, #6b7280);
}

.op-link {
  margin: 0;
  padding: 2px 0;
  border: none;
  background: transparent;
  font-size: 11px;
  color: var(--ink, #111111);
  text-decoration: underline;
}

.op-link::after {
  border: none;
}

.op-group {
  display: flex;
  flex-direction: column;
  padding-top: 4px;
  border-top: 1px solid var(--line-soft, #f0f0f0);
}

.op-group-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink, #111111);
  margin: 4px 0 2px;
}
</style>

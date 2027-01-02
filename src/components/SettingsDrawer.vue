<template>
  <view v-if="open" class="drawer-root" @tap="emit('close')">
    <view class="drawer-panel" @tap.stop>
      <view class="drawer-head">
        <text class="drawer-title">设置与数据</text>
        <button type="button" class="drawer-close" @tap="emit('close')">关闭</button>
      </view>
      <scroll-view scroll-y class="drawer-body">
        <view class="sec-label">语音与学习</view>
        <view class="phonetic-card">
          <text class="phonetic-card-title">音标体系</text>
          <text class="phonetic-card-sub">
            全局生效，同步应用于音标课堂、通关检验与背单词
          </text>
          <PhoneticSystemSegment
            :model-value="phoneticSystem"
            @update:model-value="onPhoneticSystemChange"
          />
          <text class="phonetic-preview">{{ phoneticPreview }}</text>
          <view class="random-accent-row">
            <view class="random-accent-copy">
              <text class="random-accent-title">随机口音切换（考前混合听力训练）</text>
              <text class="phonetic-card-sub">
                开启后每次出词随机使用美音或英音，并同步对应音标
              </text>
            </view>
            <switch
              :checked="randomAccent"
              color="#111111"
              @change="onRandomAccentChange"
            />
          </view>
        </view>

        <view class="phonetic-card audio-mode-card">
          <text class="phonetic-card-title">音源模式</text>
          <text class="phonetic-card-sub">
            极简统一音色：全量 Kokoro-82M，音色、语速、响度绝对一致；
            真人原声优先：优先母语者录音，缺失词自动无感回退统一音色。
          </text>
          <AudioModeSegment
            :model-value="audioMode"
            @update:model-value="onAudioModeChange"
          />
          <text class="phonetic-preview">{{ audioModePreview }}</text>
        </view>

        <view class="sec-label">离线语音包</view>
        <OfflineAudioPanel />

        <view class="sec-label">外观</view>
        <view class="phonetic-card">
          <text class="phonetic-card-title">选项布局</text>
          <text class="phonetic-card-sub">仅影响背单词四选一验收，切换后立即生效</text>
          <QuizOptionLayoutSegment
            :model-value="quizOptionLayout"
            @update:model-value="onQuizOptionLayoutChange"
          />
        </view>
        <view class="row-toggle">
          <text>纯黑夜间模式</text>
          <switch :checked="isDark" color="#111111" @change="onThemeChange" />
        </view>

        <view class="sec-label">词库</view>
        <button type="button" class="row-action" :disabled="busy" @tap="onCrossDeckSync">
          同步跨词书进度（同名词汇互通）
        </button>

        <view class="sec-label">备份</view>
        <button type="button" class="row-action" :disabled="busy" @tap="onExport">
          导出备份 JSON
        </button>
        <button type="button" class="row-action subtle" :disabled="busy" @tap="onImportTap">
          导入备份 JSON
        </button>
        <button
          v-if="hasSnapshot"
          type="button"
          class="row-action subtle"
          :disabled="busy"
          @tap="onRestoreSnapshot"
        >
          恢复上次覆盖前快照
        </button>
        <view v-if="isH5" class="hint">
          H5 导入：选择本机 vocab-backup-*.json 文件；导出将触发浏览器下载。
        </view>

        <view class="sec-label">WebDAV 同步</view>
        <view v-if="lastSyncLabel" class="hint">上次同步：{{ lastSyncLabel }}</view>
        <view v-if="isH5" class="hint warn">
          浏览器直连坚果云常被 CORS 拦截，失败时请改用备份文件，不会假装同步成功。
        </view>
        <view class="field">
          <text class="field-label">服务地址</text>
          <input
            v-model="credsForm.baseUrl"
            class="field-input"
            type="text"
            placeholder="https://dav.jianguoyun.com/dav/"
            @blur="persistCreds"
          />
        </view>
        <view class="field">
          <text class="field-label">账号邮箱</text>
          <input
            v-model="credsForm.email"
            class="field-input"
            type="text"
            placeholder="you@mail.com"
            @blur="persistCreds"
          />
        </view>
        <view class="field">
          <text class="field-label">应用密码</text>
          <input
            v-model="credsForm.appPassword"
            class="field-input"
            password
            placeholder="应用专用密码"
            @blur="persistCreds"
          />
        </view>
        <button type="button" class="row-action subtle" :disabled="busy" @tap="onTestWebDav">
          测试连接
        </button>
        <button type="button" class="row-action" :disabled="busy" @tap="onPush">立即推送到云端</button>
        <button type="button" class="row-action subtle" :disabled="busy" @tap="onPull">
          立即从云端拉取
        </button>

        <view class="sec-label">关于与数据来源</view>
        <view class="about-card">
          <text class="about-line">词表 · 词频 · 词形：ECDICT（MIT）</text>
          <text class="about-line">双音标：open-dict-data / ipa-dict（MIT）</text>
          <text class="about-line">词源 · 词根：Wiktionary · kaikki.org Wiktextract（CC BY-SA 4.0）</text>
          <text class="about-line">离线音频：Kokoro-82M（Apache-2.0）</text>
          <text class="about-note">
            四六级四包词库、词根同源索引、熟词僻义与干扰项均在构建期固化，运行时不联网；完整署名见仓库 DATA_SOURCES.md。
          </text>
        </view>
      </scroll-view>
    </view>
    <input
      v-if="isH5"
      ref="fileInputRef"
      type="file"
      accept="application/json,.json"
      class="hidden-file"
      @change="onH5FilePicked"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type { StorageRoot } from "@/core/types";
import {
  backupFilenameForDate,
  buildBackupJson,
  downloadBackupH5,
  importBackupFromJson,
  isH5Runtime,
  loadLastSyncTimeMs,
  loadProgressSnapshot,
  manualPullSync,
  manualPushSync,
  saveBackupApp,
  saveWebDavCreds,
  loadWebDavCreds,
  testWebDavSync,
  writeProgressSnapshot,
  DEFAULT_WEBDAV_BASE_URL,
} from "@/adapters/sync";
import { listDecks, loadDeck } from "@/adapters/deck/loadDeck";
import { getStorageIO, initAppStorage, saveAppStorageRoot, storageRoot } from "@/state/appStorage";
import { setThemeMode, themeMode } from "@/state/theme";
import { syncCrossDeckProgress } from "@/utils/crossDeckSync";
import PhoneticSystemSegment from "@/components/PhoneticSystemSegment.vue";
import QuizOptionLayoutSegment from "@/components/QuizOptionLayoutSegment.vue";
import {
  quizOptionLayoutFromSettings,
  type QuizOptionLayout,
} from "@/utils/quizOptionLayout";
import AudioModeSegment from "@/components/audio/AudioModeSegment.vue";
import OfflineAudioPanel from "@/components/audio/OfflineAudioPanel.vue";
import {
  audioModeFromSettings,
  type AudioMode,
} from "@/utils/audioMode";
import { preloadAudioManifest } from "@/adapters/audio/offlineManager";
import { updateSettings } from "@/core/settings";
import {
  phoneticSystemFromSettings,
  type PhoneticSystem,
} from "@/utils/pronunciation";

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
  "storage-replaced": [];
}>();

const io = getStorageIO();
const isH5 = isH5Runtime();
const busy = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);
const hasSnapshot = ref(false);
const lastSyncTimeMs = ref(0);

const credsForm = reactive({
  baseUrl: DEFAULT_WEBDAV_BASE_URL,
  email: "",
  appPassword: "",
});

function refreshSidecarStatus() {
  hasSnapshot.value = loadProgressSnapshot(io) !== null;
  lastSyncTimeMs.value = loadLastSyncTimeMs(io);
}

watch(
  () => props.open,
  (v) => {
    if (!v) return;
    const saved = loadWebDavCreds(io);
    credsForm.baseUrl = saved?.baseUrl ?? DEFAULT_WEBDAV_BASE_URL;
    credsForm.email = saved?.email ?? "";
    credsForm.appPassword = saved?.appPassword ?? "";
    refreshSidecarStatus();
  }
);

const phoneticSystem = computed(() =>
  phoneticSystemFromSettings(storageRoot.value?.settings)
);

const phoneticPreview = computed(() =>
  phoneticSystem.value === "uk"
    ? "预览：part /pɑːt/ · area /ˈeəriə/"
    : "预览：part /pɑrt/ · area /ˈɛriə/"
);

const randomAccent = computed(
  () => storageRoot.value?.settings.randomAccent === true
);

const audioMode = computed(() =>
  audioModeFromSettings(storageRoot.value?.settings)
);

const audioModePreview = computed(() =>
  audioMode.value === "human_first"
    ? "当前：真人原声优先 · 无真人录音的词自动回退 Kokoro 统一音色"
    : "当前：极简统一音色（推荐） · 所有词条使用 Kokoro 统一音色"
);

const quizOptionLayout = computed(() =>
  quizOptionLayoutFromSettings(storageRoot.value?.settings)
);

const isDark = computed(() => themeMode.value === "dark");
const lastSyncLabel = computed(() => {
  if (!lastSyncTimeMs.value) return "";
  const d = new Date(lastSyncTimeMs.value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
});

function ensureRoot(): StorageRoot {
  return storageRoot.value ?? initAppStorage();
}

function switchValue(e: Event): boolean {
  const detail = (e as unknown as { detail?: { value?: boolean } }).detail;
  return Boolean(detail?.value);
}

function onPhoneticSystemChange(next: PhoneticSystem) {
  const root = ensureRoot();
  if (phoneticSystemFromSettings(root.settings) === next) return;
  saveAppStorageRoot(updateSettings(root, { phoneticSystem: next }, Date.now()));
}

function onRandomAccentChange(e: Event) {
  const root = ensureRoot();
  const checked = switchValue(e);
  if (Boolean(root.settings.randomAccent) === checked) return;
  saveAppStorageRoot(
    updateSettings(root, { randomAccent: checked }, Date.now())
  );
}

function onAudioModeChange(next: AudioMode) {
  const root = ensureRoot();
  if (audioModeFromSettings(root.settings) === next) return;
  saveAppStorageRoot(updateSettings(root, { audioMode: next }, Date.now()));
  if (next === "human_first") {
    // 切到真人优先时预热清单（失败静默，自动回退 Kokoro）
    preloadAudioManifest();
  }
}

function onQuizOptionLayoutChange(next: QuizOptionLayout) {
  const root = ensureRoot();
  if (quizOptionLayoutFromSettings(root.settings) === next) return;
  saveAppStorageRoot(updateSettings(root, { quizOptionLayout: next }, Date.now()));
}

function onThemeChange(e: Event) {
  setThemeMode(switchValue(e) ? "dark" : "light");
}

async function onCrossDeckSync() {
  busy.value = true;
  try {
    let root = ensureRoot();
    const targetDeckId = root.settings.deckId;
    const targetPack = await loadDeck(targetDeckId);
    const otherDecks = listDecks().filter((d) => d.available && d.id !== targetDeckId);
    let totalSynced = 0;
    const now = Date.now();
    for (const meta of otherDecks) {
      const srcPack = await loadDeck(meta.id);
      const res = syncCrossDeckProgress({
        root,
        sourceWords: srcPack.words,
        targetWords: targetPack.words,
        now,
      });
      root = res.root;
      totalSynced += res.syncedCount;
    }
    if (totalSynced > 0) {
      saveAppStorageRoot(root);
      emit("storage-replaced");
      uni.showToast({ title: `已同步 ${totalSynced} 个重合词汇`, icon: "none", duration: 2400 });
    } else {
      uni.showToast({ title: "暂无可同步的跨词书进度", icon: "none" });
    }
  } finally {
    busy.value = false;
  }
}

function onRestoreSnapshot() {
  const snap = loadProgressSnapshot(io);
  if (!snap) {
    uni.showToast({ title: "暂无可恢复快照", icon: "none" });
    hasSnapshot.value = false;
    return;
  }
  const current = ensureRoot();
  uni.showModal({
    title: "恢复覆盖前快照",
    content: `将当前 ${current.progress.length} 条记录替换为快照中的 ${snap.progress.length} 条记录？`,
    confirmText: "确认恢复",
    success: (res) => {
      if (!res.confirm) return;
      writeProgressSnapshot(io, current);
      saveAppStorageRoot(snap);
      refreshSidecarStatus();
      emit("storage-replaced");
      uni.showToast({ title: "已恢复覆盖前快照", icon: "none" });
    },
  });
}

function persistCreds() {
  if (!credsForm.email.trim() || !credsForm.appPassword.trim()) {
    return;
  }
  saveWebDavCreds(io, {
    baseUrl: credsForm.baseUrl.trim() || DEFAULT_WEBDAV_BASE_URL,
    email: credsForm.email.trim(),
    appPassword: credsForm.appPassword,
  });
}

async function onExport() {
  busy.value = true;
  try {
    const root = ensureRoot();
    const json = buildBackupJson(root);
    const name = backupFilenameForDate();
    if (isH5) {
      downloadBackupH5(name, json);
      uni.showToast({ title: "已开始下载备份", icon: "none" });
    } else {
      try {
        const path = await saveBackupApp(name, json);
        uni.showToast({ title: `已保存 ${path}`, icon: "none", duration: 2500 });
      } catch {
        downloadBackupH5(name, json);
        uni.showToast({ title: "已尝试导出备份", icon: "none" });
      }
    }
  } finally {
    busy.value = false;
  }
}

function onImportTap() {
  if (isH5 && fileInputRef.value) {
    fileInputRef.value.click();
    return;
  }
  uni.chooseFile({
    count: 1,
    extension: [".json"],
    success: (res) => {
      const path = res.tempFilePaths?.[0];
      if (!path) return;
      const fs = uni.getFileSystemManager();
      fs.readFile({
        filePath: path,
        encoding: "utf-8",
        success: (r) => {
          applyImport(String(r.data ?? ""));
        },
        fail: () => {
          uni.showToast({ title: "无法读取文件", icon: "none" });
        },
      });
    },
    fail: () => {
      uni.showToast({ title: "未选择文件", icon: "none" });
    },
  });
}

function onH5FilePicked(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const text = typeof reader.result === "string" ? reader.result : "";
    applyImport(text);
    input.value = "";
  };
  reader.readAsText(file);
}

function applyImport(raw: string) {
  const current = ensureRoot();
  const beforeCount = current.progress.length;
  const result = importBackupFromJson(io, raw, current);
  if (!result.ok) {
    uni.showToast({ title: result.error, icon: "none", duration: 2800 });
    return;
  }
  saveAppStorageRoot(result.root);
  emit("storage-replaced");
  uni.showToast({
    title: `已恢复 · progress ${beforeCount}→${result.progressCount}`,
    icon: "none",
    duration: 2600,
  });
}

async function onTestWebDav() {
  busy.value = true;
  persistCreds();
  try {
    await testWebDavSync(io);
  } finally {
    busy.value = false;
  }
}

async function onPush() {
  busy.value = true;
  persistCreds();
  try {
    const root = ensureRoot();
    const next = await manualPushSync(root, io);
    if (next) {
      saveAppStorageRoot(next);
      refreshSidecarStatus();
    }
  } finally {
    busy.value = false;
  }
}

async function onPull() {
  busy.value = true;
  persistCreds();
  try {
    const root = ensureRoot();
    const next = await manualPullSync(root, io);
    if (next) {
      saveAppStorageRoot(next);
      refreshSidecarStatus();
      emit("storage-replaced");
    }
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.drawer-root {
  position: absolute;
  inset: 0;
  z-index: 40;
  background: rgba(17, 17, 17, 0.35);
}

.drawer-panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(320px, 92%);
  background: var(--surface);
  border-left: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  box-shadow: -8px 0 24px rgba(0, 0, 0, 0.06);
}

.drawer-head {
  height: 46px;
  padding: 0 16px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.drawer-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
}

.drawer-close {
  border: none;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  padding: 6px 0;
}

.drawer-body {
  flex: 1;
  padding: 12px 16px 24px;
  box-sizing: border-box;
}

.sec-label {
  margin: 14px 0 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--ink-2);
  text-transform: uppercase;
}

.sec-label:first-child {
  margin-top: 4px;
}

.phonetic-card {
  padding: 12px 0 14px;
  border-bottom: 1px solid var(--line-soft);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.phonetic-card-title {
  font-size: 14px;
  font-weight: 700;
  color: #111111;
}

.phonetic-card-sub {
  font-size: 12px;
  line-height: 1.45;
  color: #6b7280;
}

.phonetic-preview {
  font-size: 12px;
  color: #6b7280;
  margin-top: 2px;
}

.random-accent-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--line-soft);
}

.random-accent-copy {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.random-accent-title {
  font-size: 13px;
  font-weight: 600;
  color: #111111;
  line-height: 1.35;
}

.row-btn,
.row-action {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 0;
  border: none;
  border-bottom: 1px solid var(--line-soft);
  background: transparent;
  font-size: 13px;
  color: var(--ink);
  text-align: left;
}

.row-action.subtle {
  color: var(--ink-2);
}

.row-val {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.row-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid var(--line-soft);
  font-size: 13px;
  color: var(--ink);
}

.field {
  margin-bottom: 10px;
}

.field-label {
  display: block;
  font-size: 11px;
  color: var(--ink-2);
  margin-bottom: 4px;
}

.field-input {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  font-size: 12px;
  color: var(--ink);
  background: var(--bg);
}

.hint {
  font-size: 11px;
  color: var(--ink-2);
  line-height: 1.45;
  margin: 8px 0;
}

.hint.warn {
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  background: var(--bg);
}

.hidden-file {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
}
</style>
<style scoped>
.about-card {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  background: var(--bg);
}

.about-line {
  font-size: 11px;
  line-height: 1.45;
  color: var(--ink-2);
}

.about-note {
  margin-top: 3px;
  font-size: 10px;
  line-height: 1.45;
  color: var(--ink-3);
}
</style>

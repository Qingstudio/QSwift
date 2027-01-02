import { reactive, shallowRef } from "vue";
import {
  audioCacheKey,
  packCacheKey,
  type AudioTrack,
} from "./audioCacheKeys";
import {
  buildManifestUrl,
  buildPackDownloadUrl,
  resolveManifestState,
  setActiveAudioManifest,
  type AudioManifest,
  type ManifestPack,
} from "./audioManifest";
import { parseAudioFilename } from "./audioFilename";
import {
  deleteCachedAudio,
  hasCacheStorage,
  putCachedAudioBlob,
} from "./cache";
import { isAppRuntime } from "./platform";
import {
  listInstalledPacks,
  putInstalledPack,
  removeInstalledPack,
  type InstalledPackMeta,
} from "./offlineMeta";
import {
  FetchAbortedError,
  fetchBytesWithProgress,
  sha256Hex,
} from "./offlineTransfer";
import { extractZipEntries } from "./zipExtract";
import { effectiveAudioBaseUrl, type AudioMode } from "@/utils/audioMode";
import { initAppStorage } from "@/state/appStorage";

export type ManifestLoadStatus =
  | "idle"
  | "loading"
  | "ready"
  | "missing"
  | "invalid"
  | "unconfigured";

export type InstallPhase =
  | "idle"
  | "fetching"
  | "extracting"
  | "saving"
  | "done"
  | "error"
  | "cancelled";

export interface PackInstallState {
  phase: InstallPhase;
  /** 0~100；-1 表示总大小未知 */
  progress: number;
  error: string;
}

export const offlineManifest = shallowRef<AudioManifest | null>(null);

export const offlineState = reactive({
  status: "idle" as ManifestLoadStatus,
  error: "",
  baseUrl: "",
  installed: {} as Record<string, InstalledPackMeta>,
  installs: {} as Record<string, PackInstallState>,
});

const controllers = new Map<string, AbortController>();
let manifestInflight: { base: string; promise: Promise<AudioManifest | null> } | null = null;

function readSettingsBaseUrl(): string {
  try {
    return effectiveAudioBaseUrl(initAppStorage().settings);
  } catch {
    return "";
  }
}

function describeError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.startsWith("HTTP_404")) return "离线包不存在（404），可能尚未发布";
  if (msg === "TIMEOUT") return "下载超时，请检查网络后重试";
  if (msg === "FETCH_UNAVAILABLE") return "当前环境不支持网络下载";
  if (msg === "EMPTY_ZIP") return "离线包内容为空";
  if (msg === "SHA256_MISMATCH") return "校验失败：离线包与清单不一致，请重试";
  if (msg === "UNSUPPORTED_ENV") return "当前设备暂不支持离线语音包安装";
  if (/^HTTP_5\d\d$/.test(msg)) return `服务端错误（${msg.slice(5)}），请稍后重试`;
  if (/^HTTP_/.test(msg)) return `下载失败（${msg}）`;
  return "下载失败，请检查网络后重试";
}

function setInstallState(key: string, patch: Partial<PackInstallState>): void {
  const prev = offlineState.installs[key] ?? { phase: "idle", progress: 0, error: "" };
  offlineState.installs[key] = { ...prev, ...patch };
}

function clearInstallState(key: string): void {
  delete offlineState.installs[key];
}

// ---------------------------------------------------------------------------
// 清单拉取与状态
// ---------------------------------------------------------------------------

async function fetchManifest(baseUrl: string, timeoutMs: number): Promise<AudioManifest | null> {
  if (!baseUrl) {
    offlineState.status = "unconfigured";
    offlineState.error = "";
    offlineManifest.value = null;
    setActiveAudioManifest(null, "");
    return null;
  }
  offlineState.status = "loading";
  offlineState.error = "";
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer =
    controller && timeoutMs > 0
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;
  try {
    if (typeof fetch !== "function") throw new Error("FETCH_UNAVAILABLE");
    const res = await fetch(buildManifestUrl(baseUrl), { signal: controller?.signal });
    if (!res.ok) {
      offlineState.status = "missing";
      offlineState.error = res.status === 404 ? "清单尚未部署（404）" : `清单拉取失败（HTTP ${res.status}）`;
      offlineManifest.value = null;
      setActiveAudioManifest(null, baseUrl);
      return null;
    }
    const text = await res.text();
    const state = resolveManifestState(text);
    if (state.status === "ready" && state.manifest) {
      offlineState.status = "ready";
      offlineState.error = "";
      offlineManifest.value = state.manifest;
      setActiveAudioManifest(state.manifest, baseUrl);
      return state.manifest;
    }
    offlineState.status = state.status === "invalid" ? "invalid" : "missing";
    offlineState.error = state.error ?? "清单格式不正确";
    offlineManifest.value = null;
    setActiveAudioManifest(null, baseUrl);
    return null;
  } catch (e) {
    offlineState.status = "missing";
    offlineState.error = "无法连接离线包服务，将使用内置音频与系统发音";
    offlineManifest.value = null;
    setActiveAudioManifest(null, baseUrl);
    console.info("[audio-offline] manifest load failed", e);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * 拉取并缓存远端 audio_manifest.json（结果同步进模块级「当前生效清单」）。
 * 任何失败都不抛异常：状态落为 missing / invalid / unconfigured，播放链路自动降级。
 */
export async function ensureManifestLoaded(opts?: {
  baseUrl?: string;
  force?: boolean;
  timeoutMs?: number;
}): Promise<AudioManifest | null> {
  const base =
    opts?.baseUrl !== undefined ? opts.baseUrl.trim().replace(/\/+$/, "") : readSettingsBaseUrl();
  offlineState.baseUrl = base;
  if (!base) return fetchManifest("", 0);
  if (!opts?.force && manifestInflight && manifestInflight.base === base) {
    return manifestInflight.promise;
  }
  const promise = fetchManifest(base, opts?.timeoutMs ?? 8000);
  manifestInflight = { base, promise };
  try {
    return await promise;
  } finally {
    if (manifestInflight?.promise === promise) manifestInflight = null;
  }
}

/** 应用启动 / 进入设置页时预加载（不阻塞主流程） */
export function preloadAudioManifest(opts?: { baseUrl?: string; force?: boolean }): void {
  void ensureManifestLoaded(opts).catch(() => {});
  void refreshInstalled();
}

export async function refreshInstalled(): Promise<void> {
  try {
    offlineState.installed = await listInstalledPacks();
  } catch {
    offlineState.installed = {};
  }
}

/** 已安装信息与当前清单是否一致（sha 变化视为需更新） */
export function installedMetaFor(key: string): InstalledPackMeta | null {
  return offlineState.installed[key] ?? null;
}

// ---------------------------------------------------------------------------
// 离线包下载 / 解压 / 清理
// ---------------------------------------------------------------------------

const SUPPORTED_TRACKS: readonly AudioTrack[] = ["kokoro", "kokoro_slow", "human"];

function assertInstallEnv(): void {
  if (!hasCacheStorage() && isAppRuntime()) {
    // App 旧内核既无 Cache API 也无离线写盘通道
    throw new Error("UNSUPPORTED_ENV");
  }
}

export function packKeyOf(pack: Pick<ManifestPack, "packId" | "accent" | "track">): string {
  return packCacheKey(pack.packId, pack.accent, pack.track);
}

/**
 * 下载并安装单个离线包：拉取 zip → 校验 sha256 → 流式解压 → 逐条写入对应轨道 Cache Storage。
 * 全程维护状态机：fetching(0-50%) → extracting(50-95%) → saving(95-100%) → done。
 */
export async function installPack(
  pack: ManifestPack,
  opts?: { baseUrl?: string }
): Promise<void> {
  const key = packKeyOf(pack);
  if (controllers.has(key)) return; // 已在下载中
  const baseUrl = (opts?.baseUrl ?? offlineState.baseUrl ?? readSettingsBaseUrl())
    .trim()
    .replace(/\/+$/, "");
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  if (controller) controllers.set(key, controller);
  const startedAt = Date.now();
  const writtenKeys: string[] = [];

  try {
    assertInstallEnv();
    setInstallState(key, { phase: "fetching", progress: 0, error: "" });
    const url = buildPackDownloadUrl(baseUrl, pack);
    const bytes = await fetchBytesWithProgress(url, {
      signal: controller?.signal,
      retries: 2,
      onProgress: (_loaded, _total, ratio) => {
        if (ratio == null) {
          setInstallState(key, { phase: "fetching", progress: -1 });
        } else {
          setInstallState(key, { phase: "fetching", progress: Math.round(ratio * 50) });
        }
      },
    });

    if (pack.sha256) {
      const digest = await sha256Hex(bytes);
      if (digest && digest.toLowerCase() !== pack.sha256.toLowerCase()) {
        throw new Error("SHA256_MISMATCH");
      }
    }

    setInstallState(key, { phase: "extracting", progress: 50 });
    const totalHint = Math.max(1, pack.fileCount || pack.wordCount || 1);
    let saved = 0;
    const result = await extractZipEntries(
      bytes,
      async (entry) => {
        if (controller?.signal.aborted) throw new FetchAbortedError();
        if (!entry.name.toLowerCase().endsWith(".mp3")) return;
        const parsed = parseAudioFilename(entry.name);
        if (!parsed) return;
        const cacheKey = audioCacheKey(pack.accent, pack.track, parsed.wordId);
        if (!SUPPORTED_TRACKS.includes(pack.track)) return;
        const blob = new Blob([entry.data as unknown as BlobPart], { type: "audio/mpeg" });
        const ok = await putCachedAudioBlob(cacheKey, blob);
        if (!ok) throw new Error("CACHE_WRITE_FAILED");
        writtenKeys.push(cacheKey);
        saved += 1;
        setInstallState(key, {
          phase: "extracting",
          progress: Math.min(95, 50 + Math.round((saved / totalHint) * 45)),
        });
      },
      {
        filter: (name) => name.toLowerCase().endsWith(".mp3"),
        onProgress: (ratio) => {
          setInstallState(key, { phase: "extracting", progress: Math.min(95, 50 + Math.round(ratio * 45)) });
        },
      }
    );

    setInstallState(key, { phase: "saving", progress: 97 });
    await putInstalledPack({
      key,
      packId: pack.packId,
      accent: pack.accent,
      track: pack.track,
      wordCount: saved,
      byteSize: pack.byteSize,
      sha256: pack.sha256,
      installedAt: Date.now(),
      cacheKeys: writtenKeys,
    });
    await refreshInstalled();
    setInstallState(key, { phase: "done", progress: 100, error: "" });
    console.info("[audio-offline] installed", {
      key,
      words: saved,
      filesMatched: result.matched,
      elapsedMs: Date.now() - startedAt,
    });
    // done 状态保留给 UI 展示片刻，由组件/调用方决定何时清理
    if (controller) controllers.delete(key);
  } catch (e) {
    // 失败/取消：清掉已写入的半成品，避免缓存里留孤儿条目
    for (const cacheKey of writtenKeys) {
      await deleteCachedAudio(cacheKey);
    }
    if (controller) controllers.delete(key);
    if (e instanceof FetchAbortedError || controller?.signal.aborted) {
      setInstallState(key, { phase: "cancelled", progress: 0, error: "" });
      return;
    }
    const message = describeError(e);
    setInstallState(key, { phase: "error", progress: 0, error: message });
    console.info("[audio-offline] install failed", key, e);
  } finally {
    controllers.delete(key);
  }
}

/** 取消进行中的下载（已写入的条目会被回滚清理） */
export function cancelInstall(key: string): void {
  controllers.get(key)?.abort();
}

/** 删除已离线包：逐条清理 Cache Storage 并移除 IndexedDB 元数据 */
export async function removePack(key: string): Promise<void> {
  const meta = offlineState.installed[key];
  if (meta) {
    for (const cacheKey of meta.cacheKeys) {
      await deleteCachedAudio(cacheKey);
    }
  }
  await removeInstalledPack(key);
  await refreshInstalled();
  clearInstallState(key);
}

export function resetInstallState(key: string): void {
  clearInstallState(key);
}

/** 离线包条目对应的音源模式说明（UI 展示用） */
export function modeHintForTrack(track: AudioTrack, mode: AudioMode): string {
  if (track === "kokoro_slow") return "双读慢速复听使用（未安装时以常速降速兜底）";
  if (track === "kokoro") return mode === "unified" ? "当前模式使用" : "真人缺失时回退使用";
  return mode === "human_first" ? "当前模式使用" : "切换到真人原声优先后使用";
}

/** 测试用：重置模块内状态与在途请求 */
export function __resetOfflineManagerForTests(): void {
  controllers.clear();
  manifestInflight = null;
  offlineManifest.value = null;
  offlineState.status = "idle";
  offlineState.error = "";
  offlineState.baseUrl = "";
  offlineState.installed = {};
  offlineState.installs = {};
  setActiveAudioManifest(null, "");
}

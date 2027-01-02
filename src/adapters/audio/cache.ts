import {
  builtinStaticUrl,
  type BuiltinAudioAccent,
  isAppRuntime,
  isH5Runtime,
} from "./platform";

const H5_CACHE_NAME = "minimalist-vocab-audio-v2";
const APP_CACHE_DIR = "_doc/audio_cache/";
const KEY_PREFIX = "/audio-cache-v2/";

const memoryAudio = new Map<string, string>();

function logCache(msg: string, detail?: unknown): void {
  console.info(`[audio-cache] ${msg}`, detail ?? "");
}

/** 旧版缓存 Key：按文件名 + 口音（保留给单轨调用方与历史测试） */
export function accentCacheKey(
  filename: string,
  accent: BuiltinAudioAccent = "us"
): string {
  return `${accent}__${filename}`;
}

/** Cache API 是否可用（H5 / App WebView 现代内核；离线包安装依赖它） */
export function hasCacheStorage(): boolean {
  return typeof caches !== "undefined" && typeof caches.open === "function";
}

function audioKeyUrl(key: string): string {
  return `${KEY_PREFIX}${encodeURIComponent(key)}`;
}

function appKeyPath(key: string): string {
  return `${APP_CACHE_DIR}v2/${key.replace(/[^a-z0-9_.:-]/gi, "_").replace(/:/g, "_")}.mp3`;
}

/** 读取双轨音频缓存（Key 形如 `us:human:c4_0001`），命中返回可播放 URL */
export async function getCachedAudioUrl(key: string): Promise<string | null> {
  if (hasCacheStorage()) {
    try {
      const cache = await caches.open(H5_CACHE_NAME);
      const res = await cache.match(audioKeyUrl(key));
      if (!res) return null;
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    } catch (e) {
      logCache("cache api read failed", e);
      return null;
    }
  }
  if (isAppRuntime() && typeof plus !== "undefined" && plus.io) {
    const rel = appKeyPath(key);
    return new Promise((resolve) => {
      plus.io.resolveLocalFileSystemURL(
        rel,
        (entry) => resolve(entry.toLocalURL?.() ?? rel),
        () => resolve(null)
      );
    });
  }
  return memoryAudio.get(key) ?? null;
}

/** 写入双轨音频缓存（Blob；离线包逐条写入 / 边学边缓共用） */
export async function putCachedAudioBlob(key: string, blob: Blob): Promise<boolean> {
  if (hasCacheStorage()) {
    try {
      const cache = await caches.open(H5_CACHE_NAME);
      await cache.put(audioKeyUrl(key), new Response(blob));
      return true;
    } catch (e) {
      logCache("cache api write failed", e);
      return false;
    }
  }
  if (isAppRuntime() && typeof uni !== "undefined" && typeof uni.getFileSystemManager === "function") {
    // App 端由 downloadAudioToCache 走原生落盘；Blob 直接写入不可用
    return false;
  }
  memoryAudio.set(key, `memory://${key}`);
  return true;
}

/** 删除单一缓存条目（清理离线包 / 测试） */
export async function deleteCachedAudio(key: string): Promise<void> {
  if (hasCacheStorage()) {
    try {
      const cache = await caches.open(H5_CACHE_NAME);
      await cache.delete(audioKeyUrl(key));
    } catch (e) {
      logCache("cache api delete failed", e);
    }
  }
  memoryAudio.delete(key);
}

/** 在线播放成功后「边学边缓」：拉取单条 mp3 写入对应轨道缓存（失败静默） */
export async function cacheRemoteAudio(url: string, key: string): Promise<boolean> {
  if (hasCacheStorage() && typeof fetch !== "function") {
    return false;
  }
  const existing = await getCachedAudioUrl(key);
  if (existing) {
    if (existing.startsWith("blob:") || existing.startsWith("memory:")) {
      // 只是探测是否存在，不保留临时 object URL
      if (existing.startsWith("blob:") && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(existing);
      }
    }
    return true;
  }
  if (typeof fetch !== "function") return false;
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    const blob = await res.blob();
    return putCachedAudioBlob(key, blob);
  } catch (e) {
    logCache("cache remote failed", e);
    return false;
  }
}

export async function getCachedPlayableUrl(
  filename: string,
  accent: BuiltinAudioAccent = "us"
): Promise<string | null> {
  const key = accentCacheKey(filename, accent);
  if (isH5Runtime() && typeof caches !== "undefined") {
    try {
      const cache = await caches.open(H5_CACHE_NAME);
      const res = await cache.match(`/audio-cache/${key}`);
      if (!res) return null;
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    } catch (e) {
      logCache("H5 cache read failed", e);
      return null;
    }
  }

  if (isAppRuntime() && typeof plus !== "undefined" && plus.io) {
    const rel = `${APP_CACHE_DIR}${key}`;
    return new Promise((resolve) => {
      plus.io.resolveLocalFileSystemURL(
        rel,
        (entry) => {
          resolve(entry.toLocalURL?.() ?? rel);
        },
        () => resolve(null)
      );
    });
  }

  return null;
}

export async function storeDownloadedFile(
  filename: string,
  tempFilePath: string,
  accent: BuiltinAudioAccent = "us"
): Promise<string | null> {
  const key = accentCacheKey(filename, accent);
  if (isAppRuntime() && typeof plus !== "undefined" && plus.io) {
    return new Promise((resolve) => {
      plus.io.resolveLocalFileSystemURL(
        tempFilePath,
        (fileEntry) => {
          plus.io.resolveLocalFileSystemURL(
            "_doc/",
            (docEntry) => {
              docEntry.getDirectory(
                "audio_cache",
                { create: true },
                (dirEntry) => {
                  fileEntry.moveTo(
                    dirEntry,
                    key,
                    (moved) => resolve(moved.fullPath ?? `${APP_CACHE_DIR}${key}`),
                    (err) => {
                      logCache("moveTo failed", err);
                      resolve(tempFilePath);
                    }
                  );
                },
                () => resolve(tempFilePath)
              );
            },
            () => resolve(tempFilePath)
          );
        },
        () => resolve(null)
      );
    });
  }

  if (isH5Runtime() && typeof fetch !== "undefined" && typeof caches !== "undefined") {
    try {
      const res = await fetch(tempFilePath);
      if (!res.ok) return null;
      const blob = await res.blob();
      const cache = await caches.open(H5_CACHE_NAME);
      await cache.put(`/audio-cache/${key}`, new Response(blob));
      return URL.createObjectURL(blob);
    } catch (e) {
      logCache("H5 store failed", e);
      return null;
    }
  }

  return tempFilePath;
}

export async function downloadToCache(
  url: string,
  filename: string,
  accent: BuiltinAudioAccent = "us"
): Promise<string | null> {
  const key = accentCacheKey(filename, accent);
  if (typeof uni === "undefined" || typeof uni.downloadFile !== "function") {
    if (isH5Runtime() && typeof fetch !== "undefined") {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const blob = await res.blob();
        const cache = await caches.open(H5_CACHE_NAME);
        await cache.put(`/audio-cache/${key}`, new Response(blob));
        return URL.createObjectURL(blob);
      } catch (e) {
        logCache("H5 fetch prefetch failed", e);
        return null;
      }
    }
    return null;
  }

  return new Promise((resolve) => {
    uni.downloadFile({
      url,
      success: async (res) => {
        if (res.statusCode !== 200 || !res.tempFilePath) {
          resolve(null);
          return;
        }
        const stored = await storeDownloadedFile(filename, res.tempFilePath, accent);
        resolve(stored);
      },
      fail: (err) => {
        logCache("downloadFile failed", err);
        resolve(null);
      },
    });
  });
}

async function probeBuiltinUrl(url: string, appLocalPath: string): Promise<string | null> {
  if (isH5Runtime() && typeof fetch !== "undefined") {
    try {
      const res = await fetch(url, { method: "HEAD" });
      if (res.ok) return url;
      const getRes = await fetch(url, { method: "GET" });
      return getRes.ok ? url : null;
    } catch {
      return null;
    }
  }
  if (isAppRuntime()) {
    if (typeof plus !== "undefined" && plus.io) {
      return new Promise((resolve) => {
        plus.io.resolveLocalFileSystemURL(
          appLocalPath,
          (entry) => resolve(entry.toLocalURL?.() ?? url),
          () => resolve(null)
        );
      });
    }
  }
  return null;
}

export async function builtinReachable(
  filename: string,
  accent: BuiltinAudioAccent = "us",
  variant: "normal" | "slow" = "normal"
): Promise<string | null> {
  if (variant === "slow") {
    const slowUrl = builtinStaticUrl(filename, accent, "slow");
    const slowApp = `_www/static/audio/builtin/${accent}/slow/${filename}`;
    return probeBuiltinUrl(slowUrl, slowApp);
  }
  const url = builtinStaticUrl(filename, accent);
  const appPath = `_www/static/audio/builtin/${accent}/${filename}`;
  const hit = await probeBuiltinUrl(url, appPath);
  if (hit || accent !== "us") {
    return hit;
  }
  /** 兼容旧版首包：mp3 在 builtin/ 根目录 */
  const legacyUrl = `/static/audio/builtin/${filename}`;
  const legacyApp = `_www/static/audio/builtin/${filename}`;
  return probeBuiltinUrl(legacyUrl, legacyApp);
}
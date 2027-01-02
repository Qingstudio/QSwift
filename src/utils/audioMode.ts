import type { StorageRoot } from "@/core/types";

/** 双轨音源模式：unified = 极简统一音色（全量 Kokoro）；human_first = 真人原声优先（缺失回退 Kokoro） */
export type AudioMode = "unified" | "human_first";

export const DEFAULT_AUDIO_MODE: AudioMode = "unified";

export function normalizeAudioMode(value: unknown): AudioMode {
  return value === "human_first" ? "human_first" : DEFAULT_AUDIO_MODE;
}

export function audioModeFromSettings(
  settings: StorageRoot["settings"] | undefined
): AudioMode {
  return normalizeAudioMode(settings?.audioMode);
}

/** 自定义离线包 / 清单镜像基地址（R2 自定义域、GitHub Releases 下载前缀等） */
export function normalizeAudioBaseUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\/+$/, "");
}

export function audioBaseUrlFromSettings(
  settings: StorageRoot["settings"] | undefined
): string {
  return normalizeAudioBaseUrl(settings?.audioBaseUrl);
}

/** 清单 / Kokoro 流媒体基地址：设置项优先；H5 开发时默认本机 dist/releases */
export function effectiveAudioBaseUrl(
  settings: StorageRoot["settings"] | undefined
): string {
  const custom = audioBaseUrlFromSettings(settings);
  if (custom) return custom;
  try {
    const env = typeof import.meta !== "undefined" ? import.meta.env : undefined;
    if (env?.DEV && env?.MODE !== "test") {
      return "/dev-audio";
    }
  } catch {
    /* ignore */
  }
  return "";
}

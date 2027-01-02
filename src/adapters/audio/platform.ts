export type AudioRuntime = "h5" | "app" | "mp" | "unknown";

export function getAudioRuntime(): AudioRuntime {
  if (typeof uni !== "undefined" && typeof uni.getSystemInfoSync === "function") {
    try {
      const info = uni.getSystemInfoSync() as { uniPlatform?: string };
      const p = info.uniPlatform ?? "";
      if (p.startsWith("app")) return "app";
      if (p.startsWith("web") || p === "h5") return "h5";
      if (p.includes("mp")) return "mp";
    } catch {
      /* ignore */
    }
  }
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    return "h5";
  }
  return "unknown";
}

export function isH5Runtime(): boolean {
  return getAudioRuntime() === "h5";
}

export function isAppRuntime(): boolean {
  return getAudioRuntime() === "app";
}

export type BuiltinAudioAccent = "us" | "uk";

/** 首包内置目录（uni static），按口音分子目录 */
export function builtinStaticUrl(
  filename: string,
  accent: BuiltinAudioAccent = "us"
): string {
  return `/static/audio/builtin/${accent}/${filename}`;
}
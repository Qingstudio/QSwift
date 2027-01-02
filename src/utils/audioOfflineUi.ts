import type { AudioTrack } from "@/adapters/audio/audioCacheKeys";
import type { AudioAccent, ManifestPack } from "@/adapters/audio/audioManifest";
import type { InstallPhase, ManifestLoadStatus } from "@/adapters/audio/offlineManager";

export function formatMegabytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0.0 MB";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatKilobytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  return `${Math.round(bytes / 1024)} KB`;
}

export function accentLabel(accent: AudioAccent): "美音" | "英音" {
  return accent === "uk" ? "英音" : "美音";
}

export function trackLabel(track: AudioTrack): "统一包" | "真人增强包" | "慢速复听包" {
  if (track === "human") return "真人增强包";
  if (track === "kokoro_slow") return "慢速复听包";
  return "统一包";
}

/** 例：`美音统一包 · 7.1 MB` / `英音真人增强包 · 5.8 MB` */
export function packDisplayTitle(pack: Pick<ManifestPack, "accent" | "track" | "byteSize">): string {
  const name = `${accentLabel(pack.accent)}${trackLabel(pack.track)}`;
  return `${name} · ${formatMegabytes(pack.byteSize)}`;
}

export function describeManifestStatus(status: ManifestLoadStatus, error: string): string {
  switch (status) {
    case "ready":
      return "";
    case "loading":
      return "正在获取离线语音包清单…";
    case "unconfigured":
      return (
        "100 词闪电包与四六级美/英音统一包已内置首包（离线可用、无需下载）。" +
        "真人增强包为可选增强：填写「镜像地址」并点刷新后，列表会出现对应下载按钮。"
      );
    case "missing":
      return `暂时无法获取离线语音包清单（${error || "网络不可用"}），不影响正常发音。`;
    case "invalid":
      return `离线语音包清单格式异常（${error || "解析失败"}），已忽略。`;
    default:
      return "正在准备离线语音包…";
  }
}

export function describeInstallPhase(phase: InstallPhase): string {
  switch (phase) {
    case "fetching":
      return "下载中";
    case "extracting":
      return "解压写入中";
    case "saving":
      return "保存索引中";
    case "done":
      return "已完成";
    case "error":
      return "下载失败";
    case "cancelled":
      return "已取消";
    default:
      return "";
  }
}

/** 进度文案：下载/解压百分比；总大小未知时显示「下载中…」 */
export function installProgressText(phase: InstallPhase, progress: number): string {
  const label = describeInstallPhase(phase);
  if (progress < 0) return `${label}…`;
  return `${label} ${Math.round(progress)}%`;
}

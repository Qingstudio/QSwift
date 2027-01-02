import type { ManifestPack } from "@/adapters/audio/audioManifest";
import { isBuiltinOfflinePack } from "@/adapters/audio/audioManifest";
import type { InstalledPackMeta } from "@/adapters/audio/offlineMeta";
import type { AudioTrack } from "@/adapters/audio/audioCacheKeys";
import type { AudioMode } from "@/utils/audioMode";
import { packDisplayTitle } from "./audioOfflineUi";

export interface OfflinePanelInstallView {
  phase: string;
  progress: number;
  error: string;
}

export interface OfflinePanelRow {
  key: string;
  pack: ManifestPack;
  title: string;
  subtitle: string;
  installed: boolean;
  outdated: boolean;
  /** 已随首包内置（无需下载，不显示下载/删除按钮） */
  builtin: boolean;
  install: OfflinePanelInstallView | null;
}

export interface OfflinePanelGroup {
  packId: string;
  deckName: string;
  rows: OfflinePanelRow[];
}

export interface AllocatePackGroupsInput<TInstall extends OfflinePanelInstallView> {
  packs: ManifestPack[];
  installed: Record<string, InstalledPackMeta>;
  installs: Record<string, TInstall>;
  /** deckId → 排序序号（词书列表顺序） */
  deckOrder: Map<string, number>;
  /** deckId → 展示名 */
  deckName: Map<string, string>;
  preferredAccent: "us" | "uk";
  mode: AudioMode;
}

export function offlinePackKey(pack: Pick<ManifestPack, "packId" | "accent" | "track">): string {
  return `${pack.packId}:${pack.accent}:${pack.track}`;
}

/**
 * 离线语音包面板分组：
 * 同词包的包归为一组；当前口音 / 当前模式常用轨道排在前面；组内顺序稳定。
 */
export function allocatePackGroups<TInstall extends OfflinePanelInstallView>(
  input: AllocatePackGroupsInput<TInstall>
): Array<Omit<OfflinePanelGroup, "rows"> & { rows: Array<OfflinePanelRow & { install: TInstall | null }> }> {
  const accentRank = (accent: "us" | "uk") => (accent === input.preferredAccent ? 0 : 1);
  const trackRank = (track: AudioTrack) => {
    if (input.mode === "human_first") {
      if (track === "human") return 0;
      return track === "kokoro" ? 1 : 2;
    }
    if (track === "kokoro") return 0;
    return track === "kokoro_slow" ? 1 : 2;
  };
  const sorted = [...input.packs].sort((a, b) => {
    const d =
      (input.deckOrder.get(a.packId) ?? 999) - (input.deckOrder.get(b.packId) ?? 999);
    if (d !== 0) return d;
    if (a.packId !== b.packId) return a.packId.localeCompare(b.packId);
    if (a.accent !== b.accent) return accentRank(a.accent) - accentRank(b.accent);
    if (a.track !== b.track) return trackRank(a.track) - trackRank(b.track);
    return 0;
  });

  const groups: Array<
    Omit<OfflinePanelGroup, "rows"> & { rows: Array<OfflinePanelRow & { install: TInstall | null }> }
  > = [];
  const byId = new Map<string, (typeof groups)[number]>();
  for (const pack of sorted) {
    let group = byId.get(pack.packId);
    if (!group) {
      group = {
        packId: pack.packId,
        deckName: input.deckName.get(pack.packId) ?? pack.packId,
        rows: [],
      };
      byId.set(pack.packId, group);
      groups.push(group);
    }
    const key = offlinePackKey(pack);
    const installed = input.installed[key] ?? null;
    const outdated = Boolean(
      installed && installed.sha256 && pack.sha256 && installed.sha256 !== pack.sha256
    );
    const subtitleParts = [
      input.deckName.get(pack.packId) ?? pack.packId,
      `${pack.wordCount} 词`,
    ];
    if (!pack.complete) subtitleParts.push("部分收录");
    group.rows.push({
      key,
      pack,
      title: packDisplayTitle(pack),
      subtitle: subtitleParts.join(" · "),
      installed: Boolean(installed),
      outdated,
      builtin: isBuiltinOfflinePack(pack),
      install: input.installs[key] ?? null,
    });
  }
  return groups;
}

import type { StorageRoot } from "./types";

export function updateSettings(
  root: StorageRoot,
  patch: Partial<StorageRoot["settings"]>,
  now: number
): StorageRoot {
  return {
    ...root,
    settings: { ...root.settings, ...patch },
    settingsUpdatedAt: now,
  };
}
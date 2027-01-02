import type { StorageRoot } from "@/core/types";
import type { PhoneticSystem } from "@/utils/pronunciation";

type LegacySettings = StorageRoot["settings"] & {
  pronunciationAccent?: PhoneticSystem;
  phoneticsPronunciationAccent?: PhoneticSystem;
};

function legacyAccent(value: unknown): PhoneticSystem | undefined {
  if (value === "uk" || value === "us") return value;
  return undefined;
}

/** 从背单词 → 音标课堂 → 通关检验（与课堂同源字段）顺序解析历史配置 */
export function resolvePhoneticSystemFromLegacy(
  settings: LegacySettings
): PhoneticSystem {
  return (
    legacyAccent(settings.pronunciationAccent) ??
    legacyAccent(settings.phoneticsPronunciationAccent) ??
    "us"
  );
}

function stripLegacyPhoneticFields(
  settings: LegacySettings
): StorageRoot["settings"] {
  const {
    pronunciationAccent: _a,
    phoneticsPronunciationAccent: _b,
    ...rest
  } = settings;
  return rest as StorageRoot["settings"];
}

/** 统一 phoneticSystem，并移除模块级旧字段 */
export function migratePhoneticSystemSettings(
  root: StorageRoot
): { root: StorageRoot; changed: boolean } {
  const legacy = root.settings as LegacySettings;
  const hasUnified =
    legacy.phoneticSystem === "uk" || legacy.phoneticSystem === "us";
  const hasLegacy =
    legacy.pronunciationAccent != null ||
    legacy.phoneticsPronunciationAccent != null;
  const hasRandomAccent = typeof legacy.randomAccent === "boolean";

  if (hasUnified && !hasLegacy && hasRandomAccent) {
    return { root, changed: false };
  }

  const phoneticSystem = hasUnified
    ? legacy.phoneticSystem!
    : resolvePhoneticSystemFromLegacy(legacy);
  const randomAccent = hasRandomAccent ? Boolean(legacy.randomAccent) : false;

  const nextSettings: StorageRoot["settings"] = {
    ...stripLegacyPhoneticFields(legacy),
    phoneticSystem,
    randomAccent,
  };

  return {
    root: { ...root, settings: nextSettings },
    changed: true,
  };
}

export function migrateStorageRoot(root: StorageRoot): StorageRoot {
  return migratePhoneticSystemSettings(root).root;
}
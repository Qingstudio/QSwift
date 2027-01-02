import type { StorageRoot, WordItem } from "@/core/types";

export type PhoneticSystem = "us" | "uk";
/** @deprecated 别名，逐步统一为 PhoneticSystem */
export type PronunciationAccent = PhoneticSystem;

export type WordIpaFields = WordItem & {
  ipaUs?: string;
  ipaUk?: string;
};

export function normalizePhoneticSystem(
  value: PhoneticSystem | undefined
): PhoneticSystem {
  return value === "uk" ? "uk" : "us";
}

export function normalizeAccent(value: PhoneticSystem | undefined): PhoneticSystem {
  return normalizePhoneticSystem(value);
}

export function phoneticSystemFromSettings(
  settings: StorageRoot["settings"] | undefined
): PhoneticSystem {
  return normalizePhoneticSystem(settings?.phoneticSystem);
}

/** @deprecated 使用 phoneticSystemFromSettings */
export function vocabAccentFromSettings(
  settings: StorageRoot["settings"] | undefined
): PhoneticSystem {
  return phoneticSystemFromSettings(settings);
}

/** @deprecated 使用 phoneticSystemFromSettings */
export function phoneticsAccentFromSettings(
  settings: StorageRoot["settings"] | undefined
): PhoneticSystem {
  return phoneticSystemFromSettings(settings);
}

/** 设置与词库展示用音标（无英式字段时回退通用 ipa；列表不再附加「美/英」前缀） */
export function displayIpa(word: WordItem, accent: PhoneticSystem): string {
  const w = word as WordIpaFields;
  if (accent === "uk") {
    return (w.ipaUk && w.ipaUk.trim()) || w.ipa;
  }
  return (w.ipaUs && w.ipaUs.trim()) || w.ipa;
}

export function ttsLangForAccent(accent: PhoneticSystem): string {
  return accent === "uk" ? "en-GB" : "en-US";
}
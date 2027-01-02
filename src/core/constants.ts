export const STORAGE_KEY = "vocab.progress.v1";
export const SCHEMA_VERSION = 1 as const;
export const COOLDOWN_MS = 30 * 60 * 1000;
export const DEFAULT_DECK_ID = "challenge_100";

/** 应用版本（与 src/manifest.json versionName 对齐） */
export const APP_VERSION = "1.0.1";
/** 当前发布通道标识：灰度/公测期在品牌位明确展示，避免与正式版混淆 */
export const APP_CHANNEL_LABEL = "BETA";

/** 自定义导入词单 id：custom_<timestamp>_<random> */
export const CUSTOM_DECK_ID_RE = /^custom_[a-z0-9][a-z0-9_-]{0,80}$/;

export function isCustomDeckId(deckId: string): boolean {
  return CUSTOM_DECK_ID_RE.test(deckId);
}

export function isAllowedDeckId(deckId: string): boolean {
  return ALLOWED_DECK_IDS.has(deckId) || isCustomDeckId(deckId);
}

export const ALLOWED_DECK_IDS = new Set([
  DEFAULT_DECK_ID,
  "cet4_core",
  "cet4_full",
  "cet6_inc",
  "cet6_full",
  "kaoyan_full",
  // v1 旧词包 id，启动时由 migrateLemmaProgress 迁移至 cet6_inc
  "cet6_core",
  // 旧占位 id，便于导入历史备份时不误拒
  "cet4",
  "cet6",
]);
export const STORAGE_KEY = "vocab.progress.v1";
export const SCHEMA_VERSION = 1 as const;
export const COOLDOWN_MS = 30 * 60 * 1000;
export const DEFAULT_DECK_ID = "challenge_100";

export const ALLOWED_DECK_IDS = new Set([
  DEFAULT_DECK_ID,
  "cet4_core",
  "cet4_full",
  "cet6_inc",
  "cet6_full",
  // v1 旧词包 id，启动时由 migrateLemmaProgress 迁移至 cet6_inc
  "cet6_core",
  // 旧占位 id，便于导入历史备份时不误拒
  "cet4",
  "cet6",
]);
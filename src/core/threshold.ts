const BASE_MS = 3600;
const PER_CHAR_MS = 180;
const CHAR_OFFSET = 5;
const MAX_MS = 5400;

/** SPEC §2.2 / ARBITRATION C9(8): length = English letters only, cap 5400ms */
export function calcThresholdMs(word: string): number {
  const len = word.replace(/[^a-zA-Z]/g, "").length;
  const raw = BASE_MS + Math.max(0, len - CHAR_OFFSET) * PER_CHAR_MS;
  return Math.min(MAX_MS, raw);
}
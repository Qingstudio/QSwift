import type { AutoNextOnCorrectMs } from "@/utils/autoNextOnCorrect";

/** -1 = 读完例词后再跳转 */
export type PhoneticsAutoNextOnCorrectMs = AutoNextOnCorrectMs | -1;

export const PHONETICS_AUTO_NEXT_OPTIONS: PhoneticsAutoNextOnCorrectMs[] = [
  0, 1000, 1500, 2000, 3000,
];

/** 兼容历史「读完例词后」(-1) */
const LEGACY_AFTER_EXAMPLES_MS = -1;

export const DEFAULT_PHONETICS_AUTO_NEXT_MS: PhoneticsAutoNextOnCorrectMs = 1500;

export function normalizePhoneticsAutoNextMs(
  value: unknown
): PhoneticsAutoNextOnCorrectMs {
  const n = typeof value === "number" ? value : DEFAULT_PHONETICS_AUTO_NEXT_MS;
  if ((PHONETICS_AUTO_NEXT_OPTIONS as number[]).includes(n)) {
    return n as PhoneticsAutoNextOnCorrectMs;
  }
  if (n === LEGACY_AFTER_EXAMPLES_MS) {
    return 1500;
  }
  return DEFAULT_PHONETICS_AUTO_NEXT_MS;
}

export function labelPhoneticsAutoNext(ms: PhoneticsAutoNextOnCorrectMs): string {
  if (ms === 0) return "关闭";
  if (ms === -1) return "读完例词后";
  if (ms === 1500) return "1.5s";
  return `${ms / 1000}s`;
}
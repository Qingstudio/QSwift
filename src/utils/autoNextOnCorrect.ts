export type AutoNextOnCorrectMs = 0 | 1000 | 1500 | 2000 | 3000;

export const AUTO_NEXT_ON_CORRECT_OPTIONS: AutoNextOnCorrectMs[] = [
  0, 1000, 1500, 2000, 3000,
];

export const DEFAULT_AUTO_NEXT_ON_CORRECT_MS: AutoNextOnCorrectMs = 1500;

export function normalizeAutoNextOnCorrectMs(value: unknown): AutoNextOnCorrectMs {
  const n = typeof value === "number" ? value : DEFAULT_AUTO_NEXT_ON_CORRECT_MS;
  return (AUTO_NEXT_ON_CORRECT_OPTIONS as number[]).includes(n)
    ? (n as AutoNextOnCorrectMs)
    : DEFAULT_AUTO_NEXT_ON_CORRECT_MS;
}

export function labelAutoNextOnCorrect(ms: AutoNextOnCorrectMs): string {
  if (ms === 0) {
    return "关闭";
  }
  if (ms === 1500) {
    return "1.5s";
  }
  return `${ms / 1000}s`;
}

export function cycleAutoNextOnCorrect(current: AutoNextOnCorrectMs): AutoNextOnCorrectMs {
  const idx = AUTO_NEXT_ON_CORRECT_OPTIONS.indexOf(current);
  const next = idx < 0 ? 0 : (idx + 1) % AUTO_NEXT_ON_CORRECT_OPTIONS.length;
  return AUTO_NEXT_ON_CORRECT_OPTIONS[next];
}
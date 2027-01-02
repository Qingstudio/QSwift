import type { WordItem } from "@/core/types";
import { LABEL_MASTERED } from "@/utils/labels";

export const PAUSE_MS_STEPS = [500, 1000, 1500, 2000] as const;
export type PauseMsStep = (typeof PAUSE_MS_STEPS)[number];

export function normalizePauseMs(ms: number | undefined): PauseMsStep {
  if (ms !== undefined && (PAUSE_MS_STEPS as readonly number[]).includes(ms)) {
    return ms as PauseMsStep;
  }
  const candidate = ms ?? 1000;
  let best: PauseMsStep = 1000;
  let bestDist = Infinity;
  for (const step of PAUSE_MS_STEPS) {
    const dist = Math.abs(candidate - step);
    if (dist < bestDist) {
      bestDist = dist;
      best = step;
    }
  }
  return best;
}

export function calcWordFontSize(len: number, basePx: number): string {
  if (len >= 13) return `${Math.round(basePx * 0.78)}px`;
  if (len >= 11) return `${Math.round(basePx * 0.86)}px`;
  return `${basePx}px`;
}

export function progressTag(pool: number, validHits: number): string {
  if (pool === 1) return `● ${LABEL_MASTERED}`;
  if (validHits === 1) return "◐ 1/2";
  return "○ 0/2";
}

export function getEffectivePauseMs(word: string, basePauseMs: number): number {
  const lenBuffer = Math.max(0, word.length - 6) * 80;
  return basePauseMs + lenBuffer;
}

export function nextPauseMs(current: number): PauseMsStep {
  const normalized = normalizePauseMs(current);
  const idx = PAUSE_MS_STEPS.indexOf(normalized);
  return PAUSE_MS_STEPS[(idx + 1) % PAUSE_MS_STEPS.length];
}

export function nextPlayRepeat(current: 1 | 2 | 3): 1 | 2 | 3 {
  return current === 3 ? 1 : ((current + 1) as 1 | 2 | 3);
}

export function pauseSecLabel(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

export function findWordInPack(words: WordItem[], id: string): WordItem | undefined {
  return words.find((w) => w.id === id);
}
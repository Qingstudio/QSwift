import { isPool2InCooldown as ladderPool2Cooldown } from "./scheduler/ladder";
import type { PoolId, WordProgress } from "./types";

export const DEFAULT_POOL: PoolId = 3;
export const DEFAULT_VALID_HITS = 0 as const;

export function getProgressEntry(
  progress: WordProgress[],
  wordId: string
): WordProgress | undefined {
  return progress.find((p) => p.wordId === wordId);
}

/** 稀疏读取：无记录则视为 Pool 3 / validHits 0 */
export function getEffectivePool(
  progress: WordProgress[],
  wordId: string
): PoolId {
  const entry = getProgressEntry(progress, wordId);
  return entry?.pool ?? DEFAULT_POOL;
}

export function getEffectiveValidHits(
  progress: WordProgress[],
  wordId: string
): 0 | 1 | 2 {
  const entry = getProgressEntry(progress, wordId);
  return entry?.validHits ?? DEFAULT_VALID_HITS;
}

export function isPool2InCooldown(
  progress: WordProgress[],
  wordId: string,
  now: number,
  _cooldownMs?: number
): boolean {
  const entry = getProgressEntry(progress, wordId);
  if (!entry) {
    return false;
  }
  return ladderPool2Cooldown(entry, now);
}

/** 真实掌握量 = progress 中 pool===1 的条数 */
export function countMastered(progress: WordProgress[]): number {
  return progress.filter((p) => p.pool === 1).length;
}

export function upsertProgress(
  progress: WordProgress[],
  next: WordProgress,
  rootProgressUpdatedAt: number
): { progress: WordProgress[]; progressUpdatedAt: number } {
  const idx = progress.findIndex((p) => p.wordId === next.wordId);
  const updated: WordProgress = {
    ...next,
    updatedAt: rootProgressUpdatedAt,
  };
  if (idx >= 0) {
    const copy = progress.slice();
    copy[idx] = updated;
    return { progress: copy, progressUpdatedAt: rootProgressUpdatedAt };
  }
  return {
    progress: [...progress, updated],
    progressUpdatedAt: rootProgressUpdatedAt,
  };
}
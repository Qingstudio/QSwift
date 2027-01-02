import { isPool2InCooldown } from "./scheduler/ladder";
import { DEFAULT_POOL, DEFAULT_VALID_HITS } from "./progress";
import type { PoolId, WordProgress } from "./types";

/** 只读 wordId → 进度 索引；同一 progress 数组版本内复用 */
export type ProgressIndex = ReadonlyMap<string, WordProgress>;

export function buildProgressIndex(progress: WordProgress[]): ProgressIndex {
  const map = new Map<string, WordProgress>();
  for (const p of progress) {
    map.set(p.wordId, p);
  }
  return map;
}

export function getProgressFromIndex(
  index: ProgressIndex,
  wordId: string
): WordProgress | undefined {
  return index.get(wordId);
}

export function getEffectivePoolFromIndex(
  index: ProgressIndex,
  wordId: string
): PoolId {
  return index.get(wordId)?.pool ?? DEFAULT_POOL;
}

export function getEffectiveValidHitsFromIndex(
  index: ProgressIndex,
  wordId: string
): 0 | 1 | 2 {
  return index.get(wordId)?.validHits ?? DEFAULT_VALID_HITS;
}

export function isPool2InCooldownFromIndex(
  index: ProgressIndex,
  wordId: string,
  now: number,
  _cooldownMs?: number
): boolean {
  const entry = index.get(wordId);
  if (!entry) {
    return false;
  }
  return isPool2InCooldown(entry, now);
}
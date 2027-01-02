import { getProgressEntry, upsertProgress } from "@/core/progress";
import type { StorageRoot, WordItem, WordProgress } from "@/core/types";

function normLemma(word: string): string {
  return word.trim().toLowerCase();
}

function progressRank(p: WordProgress): number {
  if (p.pool === 1) return 300 + p.validHits;
  if (p.pool === 2) return 200 + p.validHits;
  return p.validHits;
}

function shouldAdopt(source: WordProgress, target: WordProgress | undefined): boolean {
  if (!target) {
    return source.pool !== 3 || source.validHits > 0 || source.isStarred;
  }
  const sRank = progressRank(source);
  const tRank = progressRank(target);
  if (sRank > tRank) return true;
  if (sRank === tRank && source.isStarred && !target.isStarred) return true;
  return false;
}

export interface CrossDeckMatchSummary {
  syncableCount: number;
  pairs: Array<{ targetWordId: string; source: WordProgress }>;
}

/**
 * 扫描源词书与目标词书间按 lemma（大小写无关）可同步的进度。
 * 仅在源词条掌握度更高（或星标需同步）时返回。
 */
export function findCrossDeckMatches(params: {
  progress: WordProgress[];
  sourceWords: WordItem[];
  targetWords: WordItem[];
}): CrossDeckMatchSummary {
  const { progress, sourceWords, targetWords } = params;
  const bestByLemma = new Map<string, WordProgress>();

  for (const w of sourceWords) {
    const entry = getProgressEntry(progress, w.id);
    if (!entry) continue;
    const key = normLemma(w.word);
    const prev = bestByLemma.get(key);
    if (!prev || shouldAdopt(entry, prev)) {
      bestByLemma.set(key, entry);
    }
  }

  const pairs: Array<{ targetWordId: string; source: WordProgress }> = [];
  for (const tw of targetWords) {
    const src = bestByLemma.get(normLemma(tw.word));
    if (!src || src.wordId === tw.id) continue;
    const existing = getProgressEntry(progress, tw.id);
    if (shouldAdopt(src, existing)) {
      pairs.push({ targetWordId: tw.id, source: src });
    }
  }

  return { syncableCount: pairs.length, pairs };
}

/**
 * 将源词书的更高掌握度按 lemma 复制到目标词书对应 wordId，保持稀疏存储。
 */
export function syncCrossDeckProgress(params: {
  root: StorageRoot;
  sourceWords: WordItem[];
  targetWords: WordItem[];
  now: number;
}): { root: StorageRoot; syncedCount: number } {
  const { root, sourceWords, targetWords, now } = params;
  const { pairs } = findCrossDeckMatches({
    progress: root.progress,
    sourceWords,
    targetWords,
  });
  if (pairs.length === 0) {
    return { root, syncedCount: 0 };
  }

  let nextProgress = root.progress;
  for (const { targetWordId, source } of pairs) {
    const existing = getProgressEntry(nextProgress, targetWordId);
    const merged: WordProgress = {
      wordId: targetWordId,
      pool: existing && progressRank(existing) > progressRank(source) ? existing.pool : source.pool,
      validHits:
        existing && progressRank(existing) > progressRank(source)
          ? existing.validHits
          : source.validHits,
      lastValidHitAt: Math.max(existing?.lastValidHitAt ?? 0, source.lastValidHitAt),
      isStarred: Boolean(existing?.isStarred || source.isStarred),
      isMasteredManual: Boolean(existing?.isMasteredManual || source.isMasteredManual),
      reviewCount: Math.max(existing?.reviewCount ?? 0, source.reviewCount),
      updatedAt: now,
      deviceId: root.deviceId,
    };
    nextProgress = upsertProgress(nextProgress, merged, now).progress;
  }

  return {
    root: {
      ...root,
      progress: nextProgress,
      progressUpdatedAt: now,
    },
    syncedCount: pairs.length,
  };
}

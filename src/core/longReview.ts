import type { WordProgress } from "./types";

/** 长期复习：按本地时区日历日，24 小时毫秒 */
export const LONG_REVIEW_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 阶段间隔：1→1 天、2→3 天、3→7 天、4→14 天、5→30 天、6→60 天（封顶）。
 * 下标按阶段号取值（下标 0 为占位）。
 */
export const LONG_REVIEW_STAGE_DAYS = [1, 1, 3, 7, 14, 30, 60] as const;

export type LongReviewStage = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * 长期复习默认开启（已从试验转正）：settings.longReviewExperiment 显式为
 * false 才关闭；undefined / true 均视为开启。关闭开关写入 false。
 */
export function isLongReviewEnabled(settings: {
  longReviewExperiment?: boolean;
}): boolean {
  return settings.longReviewExperiment !== false;
}

export function isLongReviewCandidate(progress: WordProgress): boolean {
  return progress.pool === 1 && progress.validHits === 2;
}

export function ensureLongReviewFields(
  progress: WordProgress,
  now: number
): WordProgress {
  if (!isLongReviewCandidate(progress)) {
    return progress;
  }
  if (
    progress.longReviewStage != null &&
    progress.longReviewDueAt != null &&
    Number.isFinite(progress.longReviewDueAt)
  ) {
    return progress;
  }
  const anchor = progress.lastValidHitAt > 0 ? progress.lastValidHitAt : now;
  return {
    ...progress,
    longReviewStage: 1,
    longReviewDueAt: anchor + LONG_REVIEW_DAY_MS,
  };
}

export function isLongReviewDue(progress: WordProgress, now: number): boolean {
  if (!isLongReviewCandidate(progress)) {
    return false;
  }
  const dueAt = progress.longReviewDueAt;
  if (dueAt == null || !Number.isFinite(dueAt)) {
    return false;
  }
  return dueAt <= now;
}

/** 未持久化阶段记录时，仅用 lastValidHitAt 推算是否到期（不落库） */
export function virtualLongReviewDueAt(
  progress: WordProgress,
  now: number
): number | null {
  if (!isLongReviewCandidate(progress)) {
    return null;
  }
  if (progress.longReviewDueAt != null && Number.isFinite(progress.longReviewDueAt)) {
    return progress.longReviewDueAt;
  }
  const anchor = progress.lastValidHitAt > 0 ? progress.lastValidHitAt : now;
  return anchor + LONG_REVIEW_DAY_MS;
}

export function isLongReviewDueOrVirtual(
  progress: WordProgress,
  now: number
): boolean {
  const dueAt = virtualLongReviewDueAt(progress, now);
  return dueAt != null && dueAt <= now;
}

function nextStage(stage: LongReviewStage): LongReviewStage {
  if (stage >= 6) {
    return 6;
  }
  return (stage + 1) as LongReviewStage;
}

function dueAfterStage(stage: LongReviewStage, fromMs: number): number {
  const days = LONG_REVIEW_STAGE_DAYS[stage];
  return fromMs + days * LONG_REVIEW_DAY_MS;
}

export interface LongReviewAnswerContext {
  experimentEnabled: boolean;
  isCorrect: boolean;
  isRetest: boolean;
  usedIpaHint: boolean;
  isFastValid: boolean;
  now: number;
}

/**
 * 试验开启时更新长期复习阶段；关闭时原样返回。
 * 手动标记掌握不冒充通过长期检验（advance 仍需无提示快答）。
 */
export function applyLongReviewAfterAnswer(
  progress: WordProgress,
  ctx: LongReviewAnswerContext
): WordProgress {
  if (!ctx.experimentEnabled || !isLongReviewCandidate(progress)) {
    return progress;
  }
  let next = ensureLongReviewFields(progress, ctx.now);
  const due = isLongReviewDue(next, ctx.now);

  if (!ctx.isCorrect) {
    if (!due) {
      return next;
    }
    return {
      ...next,
      longReviewStage: 1,
      longReviewDueAt: ctx.now + LONG_REVIEW_DAY_MS,
    };
  }

  if (!due || ctx.isRetest || ctx.usedIpaHint || !ctx.isFastValid) {
    return next;
  }

  const stage = (next.longReviewStage ?? 1) as LongReviewStage;
  const bumped = nextStage(stage);
  return {
    ...next,
    longReviewStage: bumped,
    longReviewDueAt: dueAfterStage(bumped, ctx.now),
  };
}

export function enrollLongReviewForWordIds(
  progress: WordProgress[],
  wordIds: readonly string[],
  now: number
): { progress: WordProgress[]; changed: boolean } {
  const targets = new Set(wordIds);
  let changed = false;
  const next = progress.map((entry) => {
    if (!targets.has(entry.wordId)) {
      return entry;
    }
    const enrolled = ensureLongReviewFields(entry, now);
    if (enrolled !== entry) {
      changed = true;
    }
    return enrolled;
  });
  return { progress: next, changed };
}

export function sortPool1WithLongReview(
  ids: string[],
  getEntry: (id: string) => WordProgress | undefined,
  deckOrder: Map<string, number>,
  now: number,
  experimentEnabled: boolean
): string[] {
  if (!experimentEnabled) {
    return sortPool1ByOldestReview(ids, getEntry, deckOrder);
  }
  const due: string[] = [];
  const notDue: string[] = [];
  for (const id of ids) {
    const entry = getEntry(id);
    if (entry && isLongReviewDueOrVirtual(entry, now)) {
      due.push(id);
    } else {
      notDue.push(id);
    }
  }
  const byDueAt = (a: string, b: string) => {
    const ea = getEntry(a);
    const eb = getEntry(b);
    const da = ea ? virtualLongReviewDueAt(ea, now) ?? 0 : 0;
    const db = eb ? virtualLongReviewDueAt(eb, now) ?? 0 : 0;
    if (da !== db) {
      return da - db;
    }
    return (deckOrder.get(a) ?? 0) - (deckOrder.get(b) ?? 0);
  };
  due.sort(byDueAt);
  const rest = sortPool1ByOldestReview(notDue, getEntry, deckOrder);
  return [...due, ...rest];
}

function reviewTimestamp(entry: WordProgress | undefined): number {
  if (!entry) {
    return 0;
  }
  return entry.lastPracticedAt ?? entry.lastValidHitAt ?? 0;
}

function sortPool1ByOldestReview(
  ids: string[],
  getEntry: (id: string) => WordProgress | undefined,
  order: Map<string, number>
): string[] {
  return [...ids].sort((a, b) => {
    const ta = reviewTimestamp(getEntry(a));
    const tb = reviewTimestamp(getEntry(b));
    if (ta !== tb) {
      return ta - tb;
    }
    return (order.get(a) ?? 0) - (order.get(b) ?? 0);
  });
}
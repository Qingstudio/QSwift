import type { WordItem, WordProgress as StoredWordProgress } from "../types";
import {
  cooldownMsForStep,
  isPool2ReviewDue,
  pool2NextDueAt,
} from "./ladder";
import { normalizeLegacyProgress } from "./types";
import {
  DEFAULT_SCHEDULER_CONFIG,
  type SchedulerConfig,
} from "./types";

export interface DebtQueueItem {
  wordId: string;
  urgency: number;
}

export interface DailyDebtSummary {
  queue: DebtQueueItem[];
  totalOverdueCount: number;
  deferredCount: number;
}

export interface SessionBatchInput {
  pool2DueIds: string[];
  pool3Ids: string[];
  pool1Ids: string[];
  /** 近 10 题答错次数（0–10） */
  recentWrongInLast10: number;
  batchSize?: number;
  exclude?: Set<string>;
}

const DEFAULT_MIX = { pool2: 0.5, pool3: 0.3, pool1: 0.2 };

function filterExclude(ids: string[], exclude?: Set<string>): string[] {
  if (!exclude || exclude.size === 0) {
    return ids;
  }
  return ids.filter((id) => !exclude.has(id));
}

function errorRate(recentWrongInLast10: number): number {
  return Math.max(0, Math.min(1, recentWrongInLast10 / 10));
}

function mixShares(recentWrongInLast10: number, debtEmpty: boolean): {
  pool2: number;
  pool3: number;
  pool1: number;
} {
  const err = errorRate(recentWrongInLast10);
  if (err >= 0.3) {
    return { pool2: 0.85, pool3: 0.1, pool1: 0.05 };
  }
  if (debtEmpty && err <= 0.1) {
    return { pool2: 0.2, pool3: 0.65, pool1: 0.15 };
  }
  return DEFAULT_MIX;
}

function take(bucket: string[], n: number): { picked: string[]; rest: string[] } {
  return { picked: bucket.slice(0, n), rest: bucket.slice(n) };
}

function interleave(
  pool2: string[],
  pool3: string[],
  pool1: string[],
  limit: number
): string[] {
  const queues = [
    [...pool2],
    [...pool3],
    [...pool1],
  ];
  const out: string[] = [];
  let i = 0;
  while (out.length < limit && queues.some((q) => q.length > 0)) {
    const q = queues[i % 3];
    if (q.length > 0) {
      out.push(q.shift()!);
    }
    i += 1;
    if (i > limit * 6) {
      break;
    }
  }
  return out;
}

export function computeDebtUrgency(
  progress: StoredWordProgress,
  now: number
): number {
  const p = normalizeLegacyProgress(progress)!;
  const dueAt = pool2NextDueAt(p);
  const cd = cooldownMsForStep(p.step);
  const overdueMs = Math.max(0, now - dueAt);
  const overdueRatio = cd > 0 ? overdueMs / cd : overdueMs > 0 ? 1 : 0;
  const errorTendency =
    p.reviewCount > 0 ? p.lapses / p.reviewCount : p.lapses > 0 ? 1 : 0;
  return 0.6 * overdueRatio + 0.4 * errorTendency;
}

export function buildDailyDebtSummary(
  entries: Array<{ wordId: string; progress: StoredWordProgress }>,
  now: number,
  config: SchedulerConfig = DEFAULT_SCHEDULER_CONFIG
): DailyDebtSummary {
  const overdue: DebtQueueItem[] = [];
  for (const { wordId, progress } of entries) {
    if (!isPool2ReviewDue(progress, now)) {
      continue;
    }
    overdue.push({
      wordId,
      urgency: computeDebtUrgency(progress, now),
    });
  }
  overdue.sort((a, b) => b.urgency - a.urgency);
  const totalOverdueCount = overdue.length;
  const queue = overdue.slice(0, config.dailyDebtCap);
  const deferredCount = Math.max(0, totalOverdueCount - queue.length);
  return { queue, totalOverdueCount, deferredCount };
}

export function buildSessionBatch(input: SessionBatchInput): string[] {
  const batchSize = input.batchSize ?? DEFAULT_SCHEDULER_CONFIG.batchSize;
  const exclude = input.exclude;
  let p2 = filterExclude(input.pool2DueIds, exclude);
  let p3 = filterExclude(input.pool3Ids, exclude);
  let p1 = filterExclude(input.pool1Ids, exclude);

  const debtEmpty = p2.length === 0;
  const mix = mixShares(input.recentWrongInLast10, debtEmpty);
  let t2 = Math.round(batchSize * mix.pool2);
  let t3 = Math.round(batchSize * mix.pool3);
  let t1 = Math.max(0, batchSize - t2 - t3);
  const err = errorRate(input.recentWrongInLast10);
  if (err >= 0.3) {
    t3 = Math.min(t3, Math.max(1, Math.round(batchSize * 0.1)));
    t2 = Math.max(t2, batchSize - t3 - t1);
  }

  const from2 = take(p2, t2);
  p2 = from2.rest;
  let picked2 = from2.picked;
  let deficit = t2 - picked2.length;

  const from3 = take(p3, err >= 0.3 ? t3 : t3 + deficit);
  p3 = from3.rest;
  let picked3 = from3.picked;
  deficit = err >= 0.3 ? t2 - picked2.length : t3 + deficit - picked3.length;

  const from1 = take(p1, t1 + deficit);
  p1 = from1.rest;
  let picked1 = from1.picked;
  deficit = batchSize - (picked2.length + picked3.length + picked1.length);

  const refillOrder =
    err >= 0.3 ? [0, 2] : err <= 0.1 && debtEmpty ? [1, 2, 0] : [0, 1, 2];
  const refillPools = [p2, p3, p1];
  const picked = [picked2, picked3, picked1];
  const poolCaps = [batchSize, err >= 0.3 ? t3 : batchSize, batchSize];
  let ridx = 0;
  while (deficit > 0 && refillPools.some((b) => b.length > 0)) {
    const poolIndex = refillOrder[ridx % refillOrder.length];
    const bucket = refillPools[poolIndex];
    if (
      bucket.length > 0 &&
      picked[poolIndex].length < poolCaps[poolIndex]
    ) {
      picked[poolIndex].push(bucket.shift()!);
      deficit -= 1;
    }
    ridx += 1;
    if (ridx > batchSize * 5) {
      break;
    }
  }
  picked2 = picked[0];
  picked3 = picked[1];
  picked1 = picked[2];

  return interleave(picked2, picked3, picked1, batchSize);
}

export function progressEntriesForDeck(
  words: WordItem[],
  getProgress: (wordId: string) => StoredWordProgress | undefined
): Array<{ wordId: string; progress: StoredWordProgress }> {
  const out: Array<{ wordId: string; progress: StoredWordProgress }> = [];
  for (const w of words) {
    const p = getProgress(w.id);
    if (p && p.pool === 2) {
      out.push({ wordId: w.id, progress: p });
    }
  }
  return out;
}
import {
  getEffectivePoolFromIndex,
  getEffectiveValidHitsFromIndex,
  type ProgressIndex,
} from "../progressIndex";
import { isLongReviewDue, sortPool1WithLongReview } from "../longReview";
import type { WordItem } from "../types";
import { isPool2InCooldown } from "./ladder";

export function buildDeckOrder(words: WordItem[]): Map<string, number> {
  const order = new Map<string, number>();
  words.forEach((w, i) => order.set(w.id, i));
  return order;
}

function sortByDeckOrder(ids: string[], order: Map<string, number>): string[] {
  return [...ids].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
}

function sortPool1Bucket(
  ids: string[],
  index: ProgressIndex,
  order: Map<string, number>,
  now: number,
  longReviewExperiment: boolean
): string[] {
  return sortPool1WithLongReview(
    ids,
    (id) => index.get(id),
    order,
    now,
    longReviewExperiment
  );
}

export function targetsForGroupSize(
  groupSize: number,
  opts?: { dueCount?: number; longReviewEnabled?: boolean }
): { pool2: number; pool3: number; pool1: number } {
  const due = opts?.longReviewEnabled ? (opts.dueCount ?? 0) : 0;
  let pool2Share = 0.5;
  let pool3Share = 0.3;
  if (due >= groupSize * 2) {
    pool2Share = 0.2;
    pool3Share = 0.1;
  } else if (due >= groupSize) {
    pool2Share = 0.3;
    pool3Share = 0.15;
  }
  const pool2 = Math.round(groupSize * pool2Share);
  const pool3 = Math.round(groupSize * pool3Share);
  return { pool2, pool3, pool1: Math.max(0, groupSize - pool2 - pool3) };
}

export interface DeckBuckets {
  pool1: string[];
  pool1DueCount: number;
  pool2Ready: string[];
  pool2Cooldown: string[];
  pool3: string[];
}

export function classifyDeck(
  words: WordItem[],
  index: ProgressIndex,
  now: number,
  order: Map<string, number>,
  longReviewExperiment: boolean
): DeckBuckets {
  const buckets: DeckBuckets = {
    pool1: [],
    pool1DueCount: 0,
    pool2Ready: [],
    pool2Cooldown: [],
    pool3: [],
  };
  for (const w of words) {
    const pool = getEffectivePoolFromIndex(index, w.id);
    if (pool === 1) {
      if (getEffectiveValidHitsFromIndex(index, w.id) === 2) {
        buckets.pool1.push(w.id);
        const entry = index.get(w.id);
        if (entry && isLongReviewDue(entry, now)) {
          buckets.pool1DueCount += 1;
        }
      } else {
        buckets.pool3.push(w.id);
      }
    } else if (pool === 3) {
      buckets.pool3.push(w.id);
    } else {
      const entry = index.get(w.id);
      if (entry && isPool2InCooldown(entry, now)) {
        buckets.pool2Cooldown.push(w.id);
      } else {
        buckets.pool2Ready.push(w.id);
      }
    }
  }
  return {
    pool1: sortPool1Bucket(buckets.pool1, index, order, now, longReviewExperiment),
    pool1DueCount: buckets.pool1DueCount,
    pool2Ready: sortByDeckOrder(buckets.pool2Ready, order),
    pool2Cooldown: sortByDeckOrder(buckets.pool2Cooldown, order),
    pool3: sortByDeckOrder(buckets.pool3, order),
  };
}
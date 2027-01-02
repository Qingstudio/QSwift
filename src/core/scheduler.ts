import { COOLDOWN_MS } from "./constants";
import {
  getEffectivePool,
  getEffectiveValidHits,
  getProgressEntry,
  isPool2InCooldown,
} from "./progress";
import type { ScheduleMode, ScheduleResult, WordItem, WordProgress } from "./types";

const WARNING_POOL2_COOLDOWN = "当前全部待加强词均在 30 分钟冷却中";

function stableSortIds(ids: string[]): string[] {
  return [...ids].sort((a, b) => a.localeCompare(b));
}

function sortPool1ByOldestReview(ids: string[], progress: WordProgress[]): string[] {
  return [...ids].sort((a, b) => {
    const ea = getProgressEntry(progress, a);
    const eb = getProgressEntry(progress, b);
    const ta = ea?.lastValidHitAt ?? 0;
    const tb = eb?.lastValidHitAt ?? 0;
    if (ta !== tb) {
      return ta - tb;
    }
    return a.localeCompare(b);
  });
}

/** 推荐配比：待加强 50% / 陌生 30% / 保级 20%，随词量等比缩放 */
function targetsForGroupSize(groupSize: number): {
  pool2: number;
  pool3: number;
  pool1: number;
} {
  const pool2 = Math.round(groupSize * 0.5);
  const pool3 = Math.round(groupSize * 0.3);
  return { pool2, pool3, pool1: Math.max(0, groupSize - pool2 - pool3) };
}

interface Buckets {
  pool1: string[];
  pool2Ready: string[];
  pool2Cooldown: string[];
  pool3: string[];
}

function classifyDeck(
  words: WordItem[],
  progress: WordProgress[],
  now: number
): Buckets {
  const buckets: Buckets = {
    pool1: [],
    pool2Ready: [],
    pool2Cooldown: [],
    pool3: [],
  };
  for (const w of words) {
    const pool = getEffectivePool(progress, w.id);
    if (pool === 1) {
      if (getEffectiveValidHits(progress, w.id) === 2) {
        buckets.pool1.push(w.id);
      } else {
        buckets.pool3.push(w.id);
      }
    } else if (pool === 3) {
      buckets.pool3.push(w.id);
    } else if (isPool2InCooldown(progress, w.id, now, COOLDOWN_MS)) {
      buckets.pool2Cooldown.push(w.id);
    } else {
      buckets.pool2Ready.push(w.id);
    }
  }
  return {
    pool1: sortPool1ByOldestReview(buckets.pool1, progress),
    pool2Ready: stableSortIds(buckets.pool2Ready),
    pool2Cooldown: stableSortIds(buckets.pool2Cooldown),
    pool3: stableSortIds(buckets.pool3),
  };
}

function takeFrom(bucket: string[], n: number): {
  picked: string[];
  rest: string[];
} {
  const picked = bucket.slice(0, n);
  return { picked, rest: bucket.slice(n) };
}

function scheduleAllMode(
  buckets: Buckets,
  groupSize: number,
  exclude: Set<string>
): string[] {
  const t = targetsForGroupSize(groupSize);
  let p1 = buckets.pool1.filter((id) => !exclude.has(id));
  let p2 = buckets.pool2Ready.filter((id) => !exclude.has(id));
  let p3 = buckets.pool3.filter((id) => !exclude.has(id));

  const selected: string[] = [];

  const fromP2 = takeFrom(p2, t.pool2);
  selected.push(...fromP2.picked);
  p2 = fromP2.rest;
  let deficit = t.pool2 - fromP2.picked.length;

  const p3Want = t.pool3 + deficit;
  const fromP3 = takeFrom(p3, p3Want);
  selected.push(...fromP3.picked);
  p3 = fromP3.rest;
  deficit = p3Want - fromP3.picked.length;

  const p1Want = t.pool1 + deficit;
  const fromP1 = takeFrom(p1, p1Want);
  selected.push(...fromP1.picked);
  p1 = fromP1.rest;
  deficit = p1Want - fromP1.picked.length;

  let remaining = groupSize - selected.length;
  const fillOrder = [p3, p2, p1] as const;
  const pools = [p3, p2, p1];
  let poolIdx = 0;
  while (remaining > 0 && poolIdx < pools.length) {
    const bucket = pools[poolIdx];
    if (bucket.length === 0) {
      poolIdx += 1;
      continue;
    }
    const take = Math.min(remaining, bucket.length);
    selected.push(...bucket.slice(0, take));
    pools[poolIdx] = bucket.slice(take);
    remaining -= take;
    if (remaining > 0) {
      poolIdx += 1;
    }
  }

  void fillOrder;
  void deficit;
  return selected.slice(0, groupSize);
}

function schedulePoolMode(
  bucket: string[],
  groupSize: number,
  exclude: Set<string>
): string[] {
  return bucket.filter((id) => !exclude.has(id)).slice(0, groupSize);
}

export function scheduleGroup(params: {
  words: WordItem[];
  progress: WordProgress[];
  mode: ScheduleMode;
  groupSize: number;
  now: number;
  excludeWordIds?: string[];
}): ScheduleResult {
  const { words, progress, mode, groupSize, now } = params;
  const exclude = new Set(params.excludeWordIds ?? []);
  const buckets = classifyDeck(words, progress, now);

  const readyCounts = {
    pool1: buckets.pool1.length,
    pool2: buckets.pool2Ready.length,
    pool3: buckets.pool3.length,
    pool2Cooldown: buckets.pool2Cooldown.length,
  };

  let wordIds: string[] = [];
  let warning: string | undefined;

  if (mode === "all") {
    wordIds = scheduleAllMode(buckets, groupSize, exclude);
  } else if (mode === "pool1") {
    wordIds = schedulePoolMode(buckets.pool1, groupSize, exclude);
  } else if (mode === "pool3") {
    wordIds = schedulePoolMode(buckets.pool3, groupSize, exclude);
  } else {
    const pool2All = stableSortIds([
      ...buckets.pool2Ready,
      ...buckets.pool2Cooldown,
    ]);
    if (
      buckets.pool2Ready.length === 0 &&
      buckets.pool2Cooldown.length > 0
    ) {
      warning = WARNING_POOL2_COOLDOWN;
    }
    wordIds = schedulePoolMode(pool2All, groupSize, exclude);
  }

  return { wordIds, readyCounts, warning };
}

/** 候补补词：取 1 个不在本组且符合当前 mode 的词 */
export function pickReplenishWord(params: {
  words: WordItem[];
  progress: WordProgress[];
  mode: ScheduleMode;
  now: number;
  excludeWordIds: string[];
}): string | null {
  const result = scheduleGroup({
    ...params,
    groupSize: 10,
  });
  const candidate = result.wordIds.find(
    (id) => !params.excludeWordIds.includes(id)
  );
  return candidate ?? null;
}
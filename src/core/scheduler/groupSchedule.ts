import { buildProgressIndex } from "../progressIndex";
import type { ScheduleMode, ScheduleResult, WordItem, WordProgress } from "../types";
import {
  buildDeckOrder,
  classifyDeck,
  targetsForGroupSize,
  type DeckBuckets,
} from "./deckBuckets";
import { buildSessionBatch } from "./queue";

const WARNING_POOL2_COOLDOWN = "当前全部待加强词均在 30 分钟冷却中";

function takeFrom(bucket: string[], n: number): { picked: string[]; rest: string[] } {
  return { picked: bucket.slice(0, n), rest: bucket.slice(n) };
}

function scheduleAllWithLongReview(
  buckets: DeckBuckets,
  groupSize: number,
  exclude: Set<string>,
  longReviewEnabled: boolean
): string[] {
  const t = targetsForGroupSize(groupSize, {
    dueCount: buckets.pool1DueCount,
    longReviewEnabled,
  });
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
  void deficit;
  return selected.slice(0, groupSize);
}

function scheduleAllMode(
  buckets: DeckBuckets,
  groupSize: number,
  exclude: Set<string>,
  longReviewEnabled: boolean,
  recentWrongInLast10: number
): string[] {
  const tilt =
    longReviewEnabled &&
    buckets.pool1DueCount >= Math.max(1, Math.floor(groupSize * 0.5));
  if (tilt) {
    return scheduleAllWithLongReview(
      buckets,
      groupSize,
      exclude,
      longReviewEnabled
    );
  }
  return buildSessionBatch({
    pool2DueIds: buckets.pool2Ready.filter((id) => !exclude.has(id)),
    pool3Ids: buckets.pool3.filter((id) => !exclude.has(id)),
    pool1Ids: buckets.pool1.filter((id) => !exclude.has(id)),
    recentWrongInLast10,
    batchSize: groupSize,
    exclude,
  });
}

function schedulePoolMode(
  bucket: string[],
  groupSize: number,
  exclude: Set<string>
): string[] {
  return bucket.filter((id) => !exclude.has(id)).slice(0, groupSize);
}

function sameIdMultiset(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((id, i) => id === sb[i]);
}

function runSchedule(params: {
  mode: ScheduleMode;
  groupSize: number;
  exclude: Set<string>;
  buckets: DeckBuckets;
  longReviewEnabled: boolean;
  recentWrongInLast10: number;
}): Pick<ScheduleResult, "wordIds" | "warning" | "practiceOnlyCooldown"> {
  const { mode, groupSize, exclude, buckets, longReviewEnabled, recentWrongInLast10 } =
    params;
  let wordIds: string[] = [];
  let warning: string | undefined;
  let practiceOnlyCooldown: boolean | undefined;

  if (mode === "all") {
    wordIds = scheduleAllMode(
      buckets,
      groupSize,
      exclude,
      longReviewEnabled,
      recentWrongInLast10
    );
  } else if (mode === "pool1") {
    wordIds = schedulePoolMode(buckets.pool1, groupSize, exclude);
  } else if (mode === "pool3") {
    wordIds = schedulePoolMode(buckets.pool3, groupSize, exclude);
  } else {
    const ready = schedulePoolMode(buckets.pool2Ready, groupSize, exclude);
    if (ready.length >= groupSize) {
      wordIds = ready;
    } else {
      const need = groupSize - ready.length;
      const cooldownFill = schedulePoolMode(
        buckets.pool2Cooldown,
        need,
        exclude
      );
      wordIds = [...ready, ...cooldownFill];
      if (cooldownFill.length > 0) {
        practiceOnlyCooldown = true;
      }
      if (buckets.pool2Ready.length === 0 && buckets.pool2Cooldown.length > 0) {
        warning = WARNING_POOL2_COOLDOWN;
      }
    }
  }

  return { wordIds, warning, practiceOnlyCooldown };
}

export function scheduleGroup(params: {
  words: WordItem[];
  progress: WordProgress[];
  mode: ScheduleMode;
  groupSize: number;
  now: number;
  excludeWordIds?: string[];
  rotateExcludeWordIds?: string[];
  longReviewExperiment?: boolean;
  recentWrongInLast10?: number;
}): ScheduleResult {
  const { words, progress, mode, groupSize, now } = params;
  const longReviewExperiment = params.longReviewExperiment === true;
  const recentWrongInLast10 = params.recentWrongInLast10 ?? 0;
  const index = buildProgressIndex(progress);
  const order = buildDeckOrder(words);
  const buckets = classifyDeck(words, index, now, order, longReviewExperiment);

  const readyCounts = {
    pool1: buckets.pool1.length,
    pool2: buckets.pool2Ready.length,
    pool3: buckets.pool3.length,
    pool2Cooldown: buckets.pool2Cooldown.length,
  };

  const baseExclude = new Set(params.excludeWordIds ?? []);
  let result = runSchedule({
    mode,
    groupSize,
    exclude: baseExclude,
    buckets,
    longReviewEnabled: longReviewExperiment,
    recentWrongInLast10,
  });

  const rotate = params.rotateExcludeWordIds ?? [];
  if (
    rotate.length > 0 &&
    result.wordIds.length > 0 &&
    sameIdMultiset(result.wordIds, rotate) &&
    words.length > groupSize
  ) {
    const rotatedExclude = new Set([...baseExclude, ...rotate]);
    const retry = runSchedule({
      mode,
      groupSize,
      exclude: rotatedExclude,
      buckets,
      longReviewEnabled: longReviewExperiment,
      recentWrongInLast10,
    });
    if (retry.wordIds.length >= result.wordIds.length) {
      result = retry;
    }
  }

  return {
    wordIds: result.wordIds,
    readyCounts,
    warning: result.warning,
    practiceOnlyCooldown: result.practiceOnlyCooldown,
  };
}
import { buildProgressIndex } from "../progressIndex";
import type { ScheduleMode, WordItem, WordProgress } from "../types";
import { buildDeckOrder, classifyDeck } from "./deckBuckets";
import { isPool2InCooldown } from "./ladder";
import { buildSessionBatch } from "./queue";
import { scheduleGroup } from "./groupSchedule";

export function pickReplenishWord(params: {
  words: WordItem[];
  progress: WordProgress[];
  mode: ScheduleMode;
  now: number;
  excludeWordIds: string[];
  groupSize?: number;
}): string | null {
  const candidatePoolSize = Math.max(10, (params.groupSize ?? 10) * 2);
  const result = scheduleGroup({
    words: params.words,
    progress: params.progress,
    mode: params.mode,
    now: params.now,
    groupSize: candidatePoolSize,
    excludeWordIds: params.excludeWordIds,
  });
  const candidate = result.wordIds.find((id) => {
    if (params.excludeWordIds.includes(id)) {
      return false;
    }
    if (params.mode !== "pool2") {
      return true;
    }
    const entry = params.progress.find((p) => p.wordId === id);
    return !entry || !isPool2InCooldown(entry, params.now);
  });
  return candidate ?? null;
}

/** 清偿后的自由刷词：仅陌生词 + Pool1 抽检，不含待加强池 */
export function buildFreeBrushBatch(params: {
  words: WordItem[];
  progress: WordProgress[];
  groupSize: number;
  now: number;
  longReviewExperiment?: boolean;
}): string[] {
  const index = buildProgressIndex(params.progress);
  const order = buildDeckOrder(params.words);
  const buckets = classifyDeck(
    params.words,
    index,
    params.now,
    order,
    params.longReviewExperiment === true
  );
  return buildSessionBatch({
    pool2DueIds: [],
    pool3Ids: buckets.pool3,
    pool1Ids: buckets.pool1,
    recentWrongInLast10: 0,
    batchSize: params.groupSize,
  });
}
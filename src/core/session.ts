import { countMastered, getProgressEntry, upsertProgress } from "./progress";
import { applyForgotRollback, makeProgressSnapshot } from "./quiz";
import { pickReplenishWord } from "./scheduler";
import type {
  ListSwipeUndoPayload,
  ProgressSnapshot,
  ScheduleMode,
  StorageRoot,
  WordItem,
  WordProgress,
} from "./types";

export interface SwipeMasterResult {
  root: StorageRoot;
  groupWordIds: string[];
  replenishedWordId: string | null;
  undo: ListSwipeUndoPayload;
  masteredCount: number;
  skippedReplenish: boolean;
}

export function swipeMaster(params: {
  root: StorageRoot;
  words: WordItem[];
  groupWordIds: string[];
  wordId: string;
  index: number;
  mode: ScheduleMode;
  now: number;
  /** 战报钻取列表：只升为 2/2，不移除词条、不补新词 */
  freezeGroup?: boolean;
}): SwipeMasterResult {
  const { root, words, groupWordIds, wordId, index, mode, now, freezeGroup } = params;
  const deviceId = root.deviceId;
  const existing = getProgressEntry(root.progress, wordId);
  const wasAlreadyMastered = existing?.pool === 1;

  const progressBefore: ProgressSnapshot = existing
    ? makeProgressSnapshot(existing)
    : {
        wordId,
        pool: 3,
        validHits: 0,
        lastValidHitAt: 0,
        isMasteredManual: false,
      };

  const nextProgress: WordProgress = {
    wordId,
    pool: 1,
    validHits: 2,
    lastValidHitAt: existing?.lastValidHitAt ?? 0,
    isStarred: existing?.isStarred ?? false,
    isMasteredManual: true,
    reviewCount: existing?.reviewCount ?? 0,
    updatedAt: now,
    deviceId,
  };

  const { progress, progressUpdatedAt } = upsertProgress(
    root.progress,
    nextProgress,
    now
  );
  let rootNext: StorageRoot = { ...root, progress, progressUpdatedAt };

  let replenishedWordId: string | null = null;
  let nextGroup: string[];
  let skippedReplenish: boolean;

  if (freezeGroup) {
    nextGroup = [...groupWordIds];
    skippedReplenish = true;
  } else {
    nextGroup = groupWordIds.filter((id) => id !== wordId);
    skippedReplenish = wasAlreadyMastered;

    if (!wasAlreadyMastered) {
      replenishedWordId = pickReplenishWord({
        words,
        progress: rootNext.progress,
        mode,
        now,
        excludeWordIds: groupWordIds,
      });
      if (replenishedWordId) {
        nextGroup = [...nextGroup, replenishedWordId];
      }
    }
  }

  return {
    root: rootNext,
    groupWordIds: nextGroup,
    replenishedWordId,
    skippedReplenish: wasAlreadyMastered,
    masteredCount: countMastered(rootNext.progress),
    undo: {
      wordId,
      index,
      progressBefore,
      replenishedWordId,
    },
  };
}

export function applyListSwipeUndo(params: {
  root: StorageRoot;
  groupWordIds: string[];
  undo: ListSwipeUndoPayload;
  now: number;
}): { root: StorageRoot; groupWordIds: string[] } {
  const { undo, now } = params;
  let groupWordIds = params.groupWordIds.slice();

  if (undo.replenishedWordId) {
    groupWordIds = groupWordIds.filter((id) => id !== undo.replenishedWordId);
  }

  if (!groupWordIds.includes(undo.wordId)) {
    const insertAt = Math.min(undo.index, groupWordIds.length);
    groupWordIds = [
      ...groupWordIds.slice(0, insertAt),
      undo.wordId,
      ...groupWordIds.slice(insertAt),
    ];
  }

  const entry = getProgressEntry(params.root.progress, undo.wordId);
  let progress = params.root.progress;
  if (entry) {
    const rolled = applyForgotRollback(entry, undo.progressBefore);
    const updated = upsertProgress(progress, { ...rolled, updatedAt: now }, now);
    progress = updated.progress;
  } else if (
    undo.progressBefore.pool === 3 &&
    undo.progressBefore.validHits === 0
  ) {
    progress = params.root.progress.filter((p) => p.wordId !== undo.wordId);
  }

  const progressUpdatedAt =
    progress.length !== params.root.progress.length ||
    entry !== undefined
      ? now
      : params.root.progressUpdatedAt;

  return {
    root: { ...params.root, progress, progressUpdatedAt },
    groupWordIds,
  };
}

export function toggleStar(params: {
  root: StorageRoot;
  wordId: string;
  now: number;
}): StorageRoot {
  const { root, wordId, now } = params;
  const deviceId = root.deviceId;
  const existing = getProgressEntry(root.progress, wordId);
  const next: WordProgress = existing
    ? { ...existing, isStarred: !existing.isStarred }
    : {
        wordId,
        pool: 3,
        validHits: 0,
        lastValidHitAt: 0,
        isStarred: true,
        isMasteredManual: false,
        reviewCount: 0,
        updatedAt: now,
        deviceId,
      };
  next.updatedAt = now;
  const { progress, progressUpdatedAt } = upsertProgress(
    root.progress,
    next,
    now
  );
  return { ...root, progress, progressUpdatedAt };
}
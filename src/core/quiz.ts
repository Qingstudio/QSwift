import { COOLDOWN_MS } from "./constants";
import { calcThresholdMs } from "./threshold";
import type {
  PoolId,
  ProgressSnapshot,
  QuizAnswerResult,
  WordItem,
  WordProgress,
} from "./types";

export interface JudgeAnswerInput {
  word: WordItem;
  progress: WordProgress | null;
  isCorrect: boolean;
  elapsedMs: number;
  usedIpaHint: boolean;
  /** 不认识 / 彻底认输：掌握度清零为 0/2（Pool 3） */
  hardResetOnMiss?: boolean;
  isRetest: boolean;
  isStarred: boolean;
  starredCorrectCountInSession: number;
  now: number;
  deviceId: string;
}

function baseProgress(input: JudgeAnswerInput): WordProgress {
  const { word, progress, deviceId, now } = input;
  if (progress) {
    return { ...progress };
  }
  return {
    wordId: word.id,
    pool: 3,
    validHits: 0,
    lastValidHitAt: 0,
    isStarred: input.isStarred,
    isMasteredManual: false,
    reviewCount: 0,
    updatedAt: now,
    deviceId,
  };
}

export function judgeAnswer(input: JudgeAnswerInput): {
  result: QuizAnswerResult;
  progress: WordProgress;
} {
  const {
    word,
    isCorrect,
    elapsedMs,
    usedIpaHint,
    isRetest,
    isStarred,
    starredCorrectCountInSession,
    now,
  } = input;

  const before = baseProgress(input);
  let pool: PoolId = before.pool;
  let validHits = before.validHits;
  let lastValidHitAt = before.lastValidHitAt;

  const threshold =
    word.thresholdMs > 0 ? word.thresholdMs : calcThresholdMs(word.word);

  let isFastValid = false;
  let isCooldownBlocked = false;
  let promotedToPool1 = false;
  let requeueInSession = false;

  if (!isCorrect) {
    if (input.hardResetOnMiss) {
      pool = 3;
      validHits = 0;
      lastValidHitAt = 0;
    } else if (pool === 1) {
      pool = 2;
      validHits = 1;
    }
    requeueInSession = true;
  } else {
    const wouldBeFast =
      !isRetest && !usedIpaHint && elapsedMs <= threshold;

    if (wouldBeFast && validHits === 1) {
      if (now - lastValidHitAt < COOLDOWN_MS) {
        isCooldownBlocked = true;
      } else {
        isFastValid = true;
        validHits = 2;
        pool = 1;
        promotedToPool1 = true;
      }
    } else if (wouldBeFast && validHits === 0) {
      isFastValid = true;
      validHits = 1;
      pool = 2;
      lastValidHitAt = now;
    } else if (wouldBeFast && validHits === 2 && pool === 1) {
      isFastValid = true;
    }

    if (isStarred && starredCorrectCountInSession < 1) {
      requeueInSession = true;
    }
  }

  const result: QuizAnswerResult = {
    wordId: word.id,
    isCorrect,
    isFastValid,
    isCooldownBlocked,
    promotedToPool1,
    newValidHits: validHits,
    newPool: pool,
    requeueInSession,
  };

  const progress: WordProgress = {
    ...before,
    pool,
    validHits,
    lastValidHitAt,
    isStarred,
    reviewCount: before.reviewCount + 1,
    updatedAt: now,
    deviceId: input.deviceId,
  };

  return { result, progress };
}

export function makeProgressSnapshot(progress: WordProgress): ProgressSnapshot {
  return {
    wordId: progress.wordId,
    pool: progress.pool,
    validHits: progress.validHits,
    lastValidHitAt: progress.lastValidHitAt,
    isMasteredManual: progress.isMasteredManual,
  };
}

/** 还不稳 / 补测入口：无视此前进度，重置为陌生生词 0/2 */
export function resetProgressToFresh(params: {
  wordId: string;
  progress: WordProgress | null;
  isStarred: boolean;
  now: number;
  deviceId: string;
}): WordProgress {
  const { wordId, progress, isStarred, now, deviceId } = params;
  const starred = progress?.isStarred ?? isStarred;
  return {
    wordId,
    pool: 3,
    validHits: 0,
    lastValidHitAt: 0,
    isStarred: starred,
    isMasteredManual: false,
    reviewCount: progress?.reviewCount ?? 0,
    updatedAt: now,
    deviceId,
  };
}

export function applyForgotRollback(
  progress: WordProgress,
  snapshot: ProgressSnapshot
): WordProgress {
  return {
    ...progress,
    pool: snapshot.pool,
    validHits: snapshot.validHits,
    lastValidHitAt: snapshot.lastValidHitAt,
    isMasteredManual: snapshot.isMasteredManual,
  };
}
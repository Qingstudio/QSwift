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
  let softCorrectCount = before.softCorrectCount ?? 0;
  let longReviewStage = before.longReviewStage;
  let longReviewDueAt = before.longReviewDueAt;

  const threshold =
    word.thresholdMs > 0 ? word.thresholdMs : calcThresholdMs(word.word);

  let isFastValid = false;
  let isCooldownBlocked = false;
  let promotedToPool1 = false;
  let justGraduated = false;
  let requeueInSession = false;
  let softBumpedToPool2 = false;

  if (!isCorrect) {
    if (input.hardResetOnMiss) {
      pool = 3;
      validHits = 0;
      lastValidHitAt = 0;
      softCorrectCount = 0;
    } else if (pool === 1) {
      pool = 2;
      validHits = 1;
      // 降级即视为刚巩固：刷新 lastValidHitAt，否则残留的旧晋升时间戳
      // 会让该词在下一轮答对时绕过 30 分钟冷却、当场重新晋升
      lastValidHitAt = now;
      softCorrectCount = 0;
      // 记忆不稳被打回巩固池：作废旧的长期复习阶段/到期点，
      // 避免重测复升后带着 stage 5/6 的过期节奏跳过间隔序列
      longReviewStage = undefined;
      longReviewDueAt = undefined;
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
        justGraduated = true;
        validHits = 2;
        pool = 2;
        lastValidHitAt = now;
        softCorrectCount = 0;
      }
    } else if (isRetest && validHits === 1 && isCorrect && !usedIpaHint) {
      // 重测豁免冷却与反应时长：1/2 的词在重测中无提示答对即晋升 2/2。
      // 但"看音标/掀拼写"等提示仍然不计有效命中：提示辅助下的重测答对
      // 只推进队列、保留 1/2，等待后续无提示验证，避免文案与落库相反。
      isFastValid = true;
      validHits = 2;
      pool = 1;
      promotedToPool1 = true;
      softCorrectCount = 0;
    } else if (wouldBeFast && validHits === 0) {
      isFastValid = true;
      validHits = 1;
      pool = 2;
      lastValidHitAt = now;
      softCorrectCount = 0;
    } else if (wouldBeFast && validHits === 2 && pool === 1) {
      isFastValid = true;
    } else if (!wouldBeFast && validHits === 0 && pool === 3) {
      // 慢答对软增量：2 次慢答对等效 1 次有效命中，避免用户反复答对却原地踏步
      softCorrectCount += 1;
      if (softCorrectCount >= 2) {
        validHits = 1;
        pool = 2;
        lastValidHitAt = now;
        softCorrectCount = 0;
        softBumpedToPool2 = true;
      }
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
    justGraduated,
    newValidHits: validHits,
    newPool: pool,
    requeueInSession,
    softBumpedToPool2,
  };

  const progress: WordProgress = {
    ...before,
    pool,
    validHits,
    lastValidHitAt,
    lastPracticedAt: now,
    isStarred,
    reviewCount: before.reviewCount + 1,
    updatedAt: now,
    deviceId: input.deviceId,
    softCorrectCount,
    longReviewStage,
    longReviewDueAt,
  };

  return { result, progress };
}

export function makeProgressSnapshot(progress: WordProgress): ProgressSnapshot {
  return {
    wordId: progress.wordId,
    pool: progress.pool,
    validHits: progress.validHits,
    lastValidHitAt: progress.lastValidHitAt,
    lastPracticedAt: progress.lastPracticedAt,
    isMasteredManual: progress.isMasteredManual,
    longReviewStage: progress.longReviewStage,
    longReviewDueAt: progress.longReviewDueAt,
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
    lastPracticedAt: snapshot.lastPracticedAt,
    isMasteredManual: snapshot.isMasteredManual,
    longReviewStage: snapshot.longReviewStage,
    longReviewDueAt: snapshot.longReviewDueAt,
  };
}
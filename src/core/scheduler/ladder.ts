import type { PoolId, WordProgress as StoredWordProgress } from "../types";
import {
  normalizeLegacyProgress,
  snapshotForRollback,
  type SchedulerWordProgress,
} from "./types";

export const COOLDOWN_LADDER_MS = [
  30 * 60 * 1000,
  12 * 60 * 60 * 1000,
  2 * 24 * 60 * 60 * 1000,
  6 * 24 * 60 * 60 * 1000,
  15 * 24 * 60 * 60 * 1000,
] as const;

export const POOL3_WRONG_COOLDOWN_MS = 10 * 60 * 1000;
export const POOL1_SPOT_CHECK_MS = 30 * 24 * 60 * 60 * 1000;

export type LadderOutcome = "FAST_HIT" | "SLOW_HIT" | "HINT_USED" | "WRONG";

export interface LadderTransitionInput {
  progress: StoredWordProgress | null;
  wordId: string;
  deviceId: string;
  outcome: LadderOutcome;
  now: number;
  implicitPool3?: boolean;
}

export interface LadderTransitionResult {
  progress: SchedulerWordProgress;
  justGraduated: boolean;
  rollbackSnapshot: StoredWordProgress | undefined;
}

function clampStep(step: number): number {
  return Math.max(0, Math.min(COOLDOWN_LADDER_MS.length - 1, step));
}

export function cooldownMsForStep(step: number, factor = 1): number {
  const idx = clampStep(step);
  return Math.round(COOLDOWN_LADDER_MS[idx] * factor);
}

export function pool2NextDueAt(progress: StoredWordProgress): number {
  const p = normalizeLegacyProgress(progress)!;
  return p.lastValidHitAt + cooldownMsForStep(p.step);
}

export function isPool2ReviewDue(progress: StoredWordProgress, now: number): boolean {
  const p = normalizeLegacyProgress(progress);
  if (!p || p.pool !== 2 || p.validHits !== 1) {
    return false;
  }
  return now >= pool2NextDueAt(p);
}

export function isPool2InCooldown(progress: StoredWordProgress, now: number): boolean {
  const p = normalizeLegacyProgress(progress);
  if (!p || p.pool !== 2 || p.validHits !== 1) {
    return false;
  }
  return now < pool2NextDueAt(p);
}

function touchPractice(
  progress: SchedulerWordProgress,
  now: number
): SchedulerWordProgress {
  return {
    ...progress,
    reviewCount: progress.reviewCount + 1,
    updatedAt: now,
    lastPracticedAt: now,
  };
}

export function applyLadderTransition(
  input: LadderTransitionInput
): LadderTransitionResult {
  const implicit = input.implicitPool3 === true || !input.progress;
  const before = normalizeLegacyProgress(input.progress, implicit);
  if (!before) {
    throw new Error("applyLadderTransition: missing progress");
  }
  const rollbackSnapshot = snapshotForRollback(input.progress, implicit);

  let next = touchPractice(
    { ...before, wordId: input.wordId || before.wordId, deviceId: input.deviceId },
    input.now
  );
  let justGraduated = false;
  const { outcome, now } = input;

  if (next.pool === 3 && next.validHits === 0) {
    if (outcome === "FAST_HIT") {
      next = {
        ...next,
        pool: 2 as PoolId,
        validHits: 1,
        step: 0,
        fastStreak: 1,
        lastValidHitAt: now,
      };
    } else {
      next = { ...next, lastValidHitAt: now };
    }
    return { progress: next, justGraduated, rollbackSnapshot };
  }

  if (next.pool === 2 && next.validHits === 1) {
    if (outcome === "FAST_HIT") {
      const step = clampStep(next.step + 1);
      const fastStreak = next.fastStreak + 1;
      next = { ...next, step, fastStreak, lastValidHitAt: now };
      if (step >= 2 && fastStreak >= 2) {
        justGraduated = true;
        next = { ...next, validHits: 2 };
      }
    } else if (outcome === "WRONG") {
      next = {
        ...next,
        step: clampStep(next.step - 2),
        fastStreak: 0,
        lapses: next.lapses + 1,
        lastValidHitAt: now,
      };
    } else {
      const cd = cooldownMsForStep(next.step);
      next = {
        ...next,
        fastStreak: 0,
        lastValidHitAt: now - Math.round(cd * 0.4),
      };
    }
    return { progress: next, justGraduated, rollbackSnapshot };
  }

  if (next.pool === 1 && next.validHits === 2) {
    if (outcome === "WRONG") {
      next = {
        ...next,
        pool: 2 as PoolId,
        validHits: 1,
        step: 1,
        fastStreak: 0,
        lapses: next.lapses + 1,
        lastValidHitAt: now,
        longReviewStage: undefined,
        longReviewDueAt: undefined,
      };
    } else {
      next = { ...next, lastValidHitAt: now };
    }
    return { progress: next, justGraduated, rollbackSnapshot };
  }

  return { progress: next, justGraduated, rollbackSnapshot };
}

export function confirmPool1Graduation(
  progress: SchedulerWordProgress,
  now: number
): SchedulerWordProgress {
  return {
    ...progress,
    pool: 1,
    validHits: 2,
    lastValidHitAt: now,
    longReviewDueAt: now + POOL1_SPOT_CHECK_MS,
    updatedAt: now,
  };
}

/** Pool 3 答错后的短冷却（无稀疏存档时不占 progress 槽） */
export function pool3WrongBlockedUntil(
  progress: StoredWordProgress | null,
  now: number
): number | null {
  if (!progress || progress.pool !== 3) {
    return null;
  }
  const until = progress.lastValidHitAt + POOL3_WRONG_COOLDOWN_MS;
  return now < until ? until : null;
}
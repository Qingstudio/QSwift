import type { PoolId, WordProgress as StoredWordProgress } from "../types";

/** 调度层进度视图（含阶梯字段默认值） */
export interface SchedulerWordProgress extends StoredWordProgress {
  step: number;
  fastStreak: number;
  lapses: number;
}

export const TELEMETRY_RING_SIZE = 50;

/** 最近 N 次词长归一化耗时的环形样本 */
export interface TimingTelemetry {
  samples: number[];
  head: number;
  count: number;
}

export interface SchedulerConfig {
  dailyDebtCap: number;
  batchSize: number;
}

export const DEFAULT_SCHEDULER_CONFIG: SchedulerConfig = {
  dailyDebtCap: 60,
  batchSize: 20,
};

export function emptyTelemetry(): TimingTelemetry {
  return {
    samples: new Array(TELEMETRY_RING_SIZE).fill(0),
    head: 0,
    count: 0,
  };
}

function clampStep(step: number): number {
  return Math.max(0, Math.min(4, Math.floor(step)));
}

/** 从 pool / validHits 推算 v1.0.7 旧存档缺失的阶梯字段，不改动其余字段 */
export function normalizeLegacyProgress(
  raw: StoredWordProgress | null | undefined,
  implicitPool3 = false
): SchedulerWordProgress | null {
  if (!raw && !implicitPool3) {
    return null;
  }

  const base: StoredWordProgress =
    raw ??
    ({
      wordId: "",
      pool: 3,
      validHits: 0,
      lastValidHitAt: 0,
      isStarred: false,
      isMasteredManual: false,
      reviewCount: 0,
      updatedAt: 0,
      deviceId: "",
    } satisfies StoredWordProgress);

  if (implicitPool3) {
    return {
      ...base,
      pool: 3,
      validHits: 0,
      step: 0,
      fastStreak: 0,
      lapses: base.lapses ?? 0,
    };
  }

  let step = raw!.step;
  let fastStreak = raw!.fastStreak;
  const lapses = raw!.lapses ?? 0;

  if (step === undefined || fastStreak === undefined) {
    if (raw!.pool === 1 && raw!.validHits === 2) {
      step = 4;
      fastStreak = 2;
    } else if (raw!.pool === 2 && raw!.validHits === 1) {
      step = 0;
      fastStreak = 1;
    } else {
      step = 0;
      fastStreak = 0;
    }
  }

  return {
    ...raw!,
    step: clampStep(step),
    fastStreak: Math.max(0, fastStreak),
    lapses: Math.max(0, lapses),
  };
}

export function snapshotForRollback(
  before: StoredWordProgress | null,
  implicitPool3: boolean
): StoredWordProgress | undefined {
  if (implicitPool3 || !before) {
    return undefined;
  }
  return { ...before };
}
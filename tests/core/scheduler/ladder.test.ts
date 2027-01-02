import { describe, expect, it } from "vitest";
import {
  COOLDOWN_LADDER_MS,
  applyLadderTransition,
  confirmPool1Graduation,
} from "../../../src/core/scheduler/ladder";
import { normalizeLegacyProgress } from "../../../src/core/scheduler/types";
import { progressEntry } from "../helpers";

const NOW = 1_700_000_000_000;
const DEVICE = "dev-1";

describe("normalizeLegacyProgress", () => {
  it("旧存档 pool2/1 推算 step 与 fastStreak", () => {
    const legacy = progressEntry("w1", { pool: 2, validHits: 1 });
    delete (legacy as { step?: number }).step;
    delete (legacy as { fastStreak?: number }).fastStreak;
    const n = normalizeLegacyProgress(legacy)!;
    expect(n.step).toBe(0);
    expect(n.fastStreak).toBe(1);
    expect(n.lapses).toBe(0);
  });

  it("pool1 毕业词推算最高档", () => {
    const legacy = progressEntry("w1", { pool: 1, validHits: 2 });
    const n = normalizeLegacyProgress(legacy)!;
    expect(n.step).toBe(4);
    expect(n.fastStreak).toBe(2);
  });
});

describe("applyLadderTransition", () => {
  it("Pool3 首次 FAST_HIT 进入 Pool2 step=0 fastStreak=1", () => {
    const r = applyLadderTransition({
      progress: null,
      wordId: "w1",
      deviceId: DEVICE,
      outcome: "FAST_HIT",
      now: NOW,
      implicitPool3: true,
    });
    expect(r.progress.pool).toBe(2);
    expect(r.progress.validHits).toBe(1);
    expect(r.progress.step).toBe(0);
    expect(r.progress.fastStreak).toBe(1);
    expect(r.rollbackSnapshot).toBeUndefined();
  });

  it("Pool2 连击 FAST_HIT 在 step>=2 且 fastStreak>=2 时毕业", () => {
    let p = progressEntry("w1", {
      pool: 2,
      validHits: 1,
      step: 0,
      fastStreak: 1,
      lastValidHitAt: NOW - COOLDOWN_LADDER_MS[0],
    });
    const first = applyLadderTransition({
      progress: p,
      wordId: "w1",
      deviceId: DEVICE,
      outcome: "FAST_HIT",
      now: NOW,
    });
    expect(first.justGraduated).toBe(false);
    expect(first.progress.step).toBe(1);
    expect(first.progress.fastStreak).toBe(2);

    const second = applyLadderTransition({
      progress: first.progress,
      wordId: "w1",
      deviceId: DEVICE,
      outcome: "FAST_HIT",
      now: NOW + 1,
    });
    expect(second.justGraduated).toBe(true);
    expect(second.progress.validHits).toBe(2);
    expect(second.progress.pool).toBe(2);
  });

  it("WRONG 降两档且 lapses+1", () => {
    const p = progressEntry("w1", {
      pool: 2,
      validHits: 1,
      step: 3,
      fastStreak: 2,
      lapses: 1,
    });
    const r = applyLadderTransition({
      progress: p,
      wordId: "w1",
      deviceId: DEVICE,
      outcome: "WRONG",
      now: NOW,
    });
    expect(r.progress.step).toBe(1);
    expect(r.progress.fastStreak).toBe(0);
    expect(r.progress.lapses).toBe(2);
  });

  it("Pool1 WRONG 回落 Pool2 step=1", () => {
    const p = progressEntry("w1", { pool: 1, validHits: 2, step: 4, fastStreak: 2 });
    const r = applyLadderTransition({
      progress: p,
      wordId: "w1",
      deviceId: DEVICE,
      outcome: "WRONG",
      now: NOW,
    });
    expect(r.progress.pool).toBe(2);
    expect(r.progress.step).toBe(1);
    expect(r.progress.validHits).toBe(1);
  });

  it("rollbackSnapshot 保留原 Pool3 稀疏态", () => {
    const before = progressEntry("w1", {
      pool: 2,
      validHits: 1,
      step: 0,
      fastStreak: 1,
    });
    const r = applyLadderTransition({
      progress: before,
      wordId: "w1",
      deviceId: DEVICE,
      outcome: "WRONG",
      now: NOW,
    });
    expect(r.rollbackSnapshot).toEqual(before);
    expect(r.progress.pool).toBe(2);
  });

  it("门禁确认后进入 Pool1 并设 30 天抽检", () => {
    const pending = progressEntry("w1", {
      pool: 2,
      validHits: 2,
      step: 2,
      fastStreak: 2,
    });
    const out = confirmPool1Graduation(
      normalizeLegacyProgress(pending)!,
      NOW
    );
    expect(out.pool).toBe(1);
    expect(out.longReviewDueAt).toBe(NOW + 30 * 24 * 60 * 60 * 1000);
  });
});
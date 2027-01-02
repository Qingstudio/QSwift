import { describe, expect, it } from "vitest";
import {
  buildDailyDebtSummary,
  buildSessionBatch,
  computeDebtUrgency,
} from "../../../src/core/scheduler/queue";
import { COOLDOWN_LADDER_MS } from "../../../src/core/scheduler/ladder";
import { progressEntry } from "../helpers";

const NOW = 2_000_000_000_000;

describe("buildDailyDebtSummary", () => {
  it("按紧急度降序并受 dailyDebtCap 截断", () => {
    const entries = [
      {
        wordId: "low",
        progress: progressEntry("low", {
          pool: 2,
          validHits: 1,
          step: 0,
          lapses: 0,
          reviewCount: 10,
          lastValidHitAt: NOW - COOLDOWN_LADDER_MS[0] - 60_000,
        }),
      },
      {
        wordId: "high",
        progress: progressEntry("high", {
          pool: 2,
          validHits: 1,
          step: 2,
          lapses: 8,
          reviewCount: 10,
          lastValidHitAt: NOW - COOLDOWN_LADDER_MS[2] * 3,
        }),
      },
    ];
    const summary = buildDailyDebtSummary(entries, NOW, {
      dailyDebtCap: 1,
      batchSize: 20,
    });
    expect(summary.totalOverdueCount).toBe(2);
    expect(summary.deferredCount).toBe(1);
    expect(summary.queue).toHaveLength(1);
    expect(summary.queue[0].wordId).toBe("high");
    expect(computeDebtUrgency(entries[1].progress, NOW)).toBeGreaterThan(
      computeDebtUrgency(entries[0].progress, NOW)
    );
  });
});

describe("buildSessionBatch", () => {
  const pool2 = Array.from({ length: 12 }, (_, i) => `p2${i}`);
  const pool3 = Array.from({ length: 10 }, (_, i) => `p3${i}`);
  const pool1 = Array.from({ length: 6 }, (_, i) => `p1${i}`);

  it("错误率 >=30% 时新词约 10%", () => {
    const batch = buildSessionBatch({
      pool2DueIds: pool2,
      pool3Ids: pool3,
      pool1Ids: pool1,
      recentWrongInLast10: 4,
      batchSize: 10,
    });
    expect(batch).toHaveLength(10);
    const newCount = batch.filter((id) => id.startsWith("p3")).length;
    expect(newCount).toBeLessThanOrEqual(2);
  });

  it("复习债为 0 且错误率低时新词约 65%", () => {
    const batch = buildSessionBatch({
      pool2DueIds: [],
      pool3Ids: pool3,
      pool1Ids: pool1,
      recentWrongInLast10: 0,
      batchSize: 10,
    });
    const newCount = batch.filter((id) => id.startsWith("p3")).length;
    expect(newCount).toBeGreaterThanOrEqual(6);
  });

  it("轮询交错混排", () => {
    const batch = buildSessionBatch({
      pool2DueIds: ["a", "b"],
      pool3Ids: ["c", "d"],
      pool1Ids: ["e", "f"],
      recentWrongInLast10: 0,
      batchSize: 6,
    });
    expect(batch[0].startsWith("p2") || ["a", "b"].includes(batch[0])).toBe(true);
    expect(new Set(batch).size).toBe(6);
  });
});
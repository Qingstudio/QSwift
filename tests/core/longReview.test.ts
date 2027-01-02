import { describe, expect, it } from "vitest";
import {
  LONG_REVIEW_DAY_MS,
  applyLongReviewAfterAnswer,
  ensureLongReviewFields,
  isLongReviewDue,
  sortPool1WithLongReview,
} from "@/core/longReview";
import type { WordProgress } from "@/core/types";

function mastered(wordId: string, lastValidHitAt: number): WordProgress {
  return {
    wordId,
    pool: 1,
    validHits: 2,
    lastValidHitAt,
    isStarred: false,
    isMasteredManual: false,
    reviewCount: 2,
    updatedAt: lastValidHitAt,
    deviceId: "d1",
  };
}

describe("longReview", () => {
  it("enrolls on demand with 1-day due from lastValidHitAt", () => {
    const now = LONG_REVIEW_DAY_MS * 10;
    const p = mastered("w1", now - LONG_REVIEW_DAY_MS * 2);
    const next = ensureLongReviewFields(p, now);
    expect(next.longReviewStage).toBe(1);
    expect(next.longReviewDueAt).toBe(p.lastValidHitAt + LONG_REVIEW_DAY_MS);
  });

  it("advances stage only on due unprompted fast pass", () => {
    const now = 2_000_000;
    let p = ensureLongReviewFields(mastered("w1", now - LONG_REVIEW_DAY_MS * 3), now);
    p = { ...p, longReviewDueAt: now - 1000 };
    expect(isLongReviewDue(p, now)).toBe(true);

    const noAdvance = applyLongReviewAfterAnswer(p, {
      experimentEnabled: true,
      isCorrect: true,
      isRetest: true,
      usedIpaHint: false,
      isFastValid: true,
      now,
    });
    expect(noAdvance.longReviewStage).toBe(1);

    const advanced = applyLongReviewAfterAnswer(p, {
      experimentEnabled: true,
      isCorrect: true,
      isRetest: false,
      usedIpaHint: false,
      isFastValid: true,
      now,
    });
    expect(advanced.longReviewStage).toBe(2);
    expect(advanced.longReviewDueAt).toBe(now + 3 * LONG_REVIEW_DAY_MS);
  });

  it("resets interval on due failure", () => {
    const now = 3_000_000;
    const p = {
      ...ensureLongReviewFields(mastered("w1", 0), now),
      longReviewStage: 3 as const,
      longReviewDueAt: now - 1,
    };
    const next = applyLongReviewAfterAnswer(p, {
      experimentEnabled: true,
      isCorrect: false,
      isRetest: false,
      usedIpaHint: false,
      isFastValid: false,
      now,
    });
    expect(next.longReviewStage).toBe(1);
    expect(next.longReviewDueAt).toBe(now + LONG_REVIEW_DAY_MS);
  });

  it("stage 4 通过进入 14 天间隔，stage 6 封顶 60 天", () => {
    const now = 4_000_000;
    let p: WordProgress = {
      ...ensureLongReviewFields(mastered("w1", 0), now),
      longReviewStage: 4 as const,
      longReviewDueAt: now - 1,
    };
    p = applyLongReviewAfterAnswer(p, {
      experimentEnabled: true,
      isCorrect: true,
      isRetest: false,
      usedIpaHint: false,
      isFastValid: true,
      now,
    });
    expect(p.longReviewStage).toBe(5);
    expect(p.longReviewDueAt).toBe(now + 30 * LONG_REVIEW_DAY_MS);

    const p6 = {
      ...p,
      longReviewStage: 6 as const,
      longReviewDueAt: now - 1,
    };
    const capped = applyLongReviewAfterAnswer(p6, {
      experimentEnabled: true,
      isCorrect: true,
      isRetest: false,
      usedIpaHint: false,
      isFastValid: true,
      now,
    });
    expect(capped.longReviewStage).toBe(6);
    expect(capped.longReviewDueAt).toBe(now + 60 * LONG_REVIEW_DAY_MS);
  });

  it("sorts due long review ahead in pool1 when experiment on", () => {
    const now = 5_000_000;
    const order = new Map([
      ["a", 0],
      ["b", 1],
      ["c", 2],
    ]);
    const entries: Record<string, WordProgress> = {
      a: { ...mastered("a", now), longReviewStage: 1, longReviewDueAt: now + 1000 },
      b: { ...mastered("b", now), longReviewStage: 1, longReviewDueAt: now - 1000 },
      c: mastered("c", now),
    };
    const sorted = sortPool1WithLongReview(
      ["a", "b", "c"],
      (id) => entries[id],
      order,
      now,
      true
    );
    expect(sorted[0]).toBe("b");
  });

  it("experiment off leaves schedule order unchanged vs oldest review", () => {
    const now = 5_000_000;
    const order = new Map([
      ["a", 0],
      ["b", 1],
    ]);
    const entries: Record<string, WordProgress> = {
      a: { ...mastered("a", now), lastPracticedAt: now - 100 },
      b: { ...mastered("b", now), lastPracticedAt: now - 500 },
    };
    const sorted = sortPool1WithLongReview(["a", "b"], (id) => entries[id], order, now, false);
    expect(sorted).toEqual(["b", "a"]);
  });
});
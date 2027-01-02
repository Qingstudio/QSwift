import { describe, expect, it } from "vitest";
import {
  classifyGroupWord,
  computeGroupReportStats,
  filterGroupWordIdsBySlice,
  sortDeckWordIdsByMastery,
} from "../../src/utils/reportGroupStats";
import type { WordProgress } from "../../src/core/types";

const NOW = 1_700_000_000_000;

function entry(
  wordId: string,
  pool: 1 | 2 | 3,
  validHits: 0 | 1 | 2,
  extra?: Partial<WordProgress>
): WordProgress {
  return {
    wordId,
    pool,
    validHits,
    lastValidHitAt: 0,
    isStarred: false,
    isMasteredManual: false,
    reviewCount: 0,
    updatedAt: NOW,
    deviceId: "dev",
    ...extra,
  };
}

describe("reportGroupStats", () => {
  const group = ["a", "b", "c", "d", "e"];

  it("三桶互斥且平账", () => {
    const progress: WordProgress[] = [
      entry("a", 1, 2),
      entry("b", 2, 1),
      entry("c", 3, 0),
      entry("d", 3, 0, { isStarred: true }),
      entry("e", 1, 2),
    ];
    const stats = computeGroupReportStats({
      progress,
      groupWordIds: group,
      promoWordIds: new Set(["a"]),
    });
    expect(stats.masteredCount).toBe(2);
    expect(stats.consolidateCount).toBe(1);
    expect(stats.freshCount).toBe(2);
    expect(
      stats.masteredCount + stats.consolidateCount + stats.freshCount
    ).toBe(5);
    expect(stats.starredInGroupCount).toBe(1);
    expect(stats.promoInGroupCount).toBe(1);
  });

  it("切片过滤与掌握排序", () => {
    const progress: WordProgress[] = [
      entry("a", 1, 2),
      entry("b", 2, 1),
      entry("c", 3, 0),
      entry("w3", 3, 0),
      entry("w1", 1, 2),
      entry("w2", 2, 1),
    ];
    const deck = ["w3", "w1", "w2"];
    expect(classifyGroupWord(progress, "w2")).toBe("consolidate");
    expect(
      filterGroupWordIdsBySlice(progress, ["a", "b", "c"], "group_fresh")
    ).toEqual(["c"]);
    const sorted = sortDeckWordIdsByMastery(progress, deck);
    expect(sorted).toEqual(["w1", "w2", "w3"]);

    const masteredDeck = ["x1", "x2", "x3"];
    const masteredProgress: WordProgress[] = [
      entry("x1", 1, 2, { updatedAt: 100 }),
      entry("x2", 1, 2, { updatedAt: 300 }),
      entry("x3", 1, 2, { updatedAt: 200 }),
    ];
    expect(sortDeckWordIdsByMastery(masteredProgress, masteredDeck)).toEqual([
      "x2",
      "x3",
      "x1",
    ]);
  });
});
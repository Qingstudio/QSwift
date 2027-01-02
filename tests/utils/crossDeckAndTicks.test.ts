import { describe, expect, it } from "vitest";
import { createDefaultStorageRoot } from "../../src/core/storage";
import { milestoneTicks } from "../../src/utils/deckMastered";
import { findCrossDeckMatches, syncCrossDeckProgress } from "../../src/utils/crossDeckSync";
import { makeWords, progressEntry } from "../core/helpers";

describe("milestoneTicks", () => {
  it("按目标量四等分：0 / 1/4 / 2/4 / 3/4 / 目标", () => {
    expect(milestoneTicks(0)).toEqual([0, 25, 50, 75, 100]);
    expect(milestoneTicks(39)).toEqual([0, 25, 50, 75, 100]);
    expect(milestoneTicks(250)).toEqual([0, 75, 150, 225, 300]);
    expect(milestoneTicks(4539)).toEqual([0, 1150, 2300, 3450, 4600]);
  });
});

describe("crossDeckSync", () => {
  it("按 lemma 将更高进度同步到目标词书", () => {
    const src = makeWords(2).map((w, i) => ({
      ...w,
      id: `c4_${i}`,
      deckId: "cet4_core",
      word: i === 0 ? "Apple" : "Unique",
    }));
    const dst = makeWords(2).map((w, i) => ({
      ...w,
      id: `c6f_${i}`,
      deckId: "cet6_full",
      word: i === 0 ? "apple" : "Other",
    }));

    const root = createDefaultStorageRoot("dev-1", 1000);
    root.progress = [
      progressEntry("c4_0", { pool: 1, validHits: 2, lastValidHitAt: 5000, isStarred: true }),
    ];

    const matches = findCrossDeckMatches({
      progress: root.progress,
      sourceWords: src,
      targetWords: dst,
    });
    expect(matches.syncableCount).toBe(1);

    const synced = syncCrossDeckProgress({
      root,
      sourceWords: src,
      targetWords: dst,
      now: 9000,
    });
    expect(synced.syncedCount).toBe(1);
    const copied = synced.root.progress.find((p) => p.wordId === "c6f_0");
    expect(copied?.pool).toBe(1);
    expect(copied?.validHits).toBe(2);
    expect(copied?.isStarred).toBe(true);
    expect(synced.root.progressUpdatedAt).toBe(9000);
  });
});

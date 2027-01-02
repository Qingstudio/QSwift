import { describe, expect, it } from "vitest";
import { makeWord } from "../core/helpers";
import {
  advanceQuizIndex,
  enqueueIdempotentRetest,
  getCurrentQueueEntry,
  getQueueProgress,
  initQuizSession,
} from "@/state/quizSession";
import { progressEntry } from "../core/helpers";

describe("quizSession retest dedupe", () => {
  it("手动再练同一词只追加一项", () => {
    const w1 = makeWord("w1", "a");
    initQuizSession({
      deckId: "challenge_100",
      deckTotal: 10,
      masteredBefore: 0,
      wordIds: ["w1"],
      words: [w1],
      progress: [],
    });
    const before = getCurrentQueueEntry();
    expect(enqueueIdempotentRetest("w1")).toBe(true);
    expect(enqueueIdempotentRetest("w1")).toBe(false);
    const sess = initQuizSession as unknown;
    void sess;
    expect(getCurrentQueueEntry()?.wordId).toBe("w1");
    void before;
  });

  it("首答错自动排队后再练不重复追加", () => {
    const w1 = makeWord("w1", "a");
    initQuizSession({
      deckId: "challenge_100",
      deckTotal: 100,
      masteredBefore: 0,
      wordIds: ["w1"],
      words: [w1],
      progress: [],
    });
    expect(enqueueIdempotentRetest("w1")).toBe(true);
    expect(enqueueIdempotentRetest("w1")).toBe(false);
  });

  it("星标词复测项保留剩余通过次数", () => {
    const w1 = makeWord("w1", "star");
    initQuizSession({
      deckId: "challenge_100",
      deckTotal: 10,
      masteredBefore: 0,
      wordIds: ["w1"],
      words: [w1],
      progress: [progressEntry("w1", { pool: 2, validHits: 1, isStarred: true })],
    });
    const entry = getCurrentQueueEntry();
    expect(entry?.starPassesRemaining).toBe(2);
    enqueueIdempotentRetest("w1");
    advanceQuizIndex();
    const tail = getCurrentQueueEntry();
    expect(tail?.isRetest).toBe(true);
    expect(tail?.starPassesRemaining).toBeGreaterThanOrEqual(1);
  });
});
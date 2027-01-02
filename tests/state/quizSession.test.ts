import { describe, expect, it } from "vitest";
import { makeWord } from "../core/helpers";
import {
  advanceQuizIndex,
  getCurrentQueueEntry,
  getQueueProgress,
  initQuizSession,
  quizSessionRevision,
  requeueWordById,
} from "../../src/state/quizSession";

describe("quizSession", () => {
  it("advanceQuizIndex 后当前词条会变", () => {
    const w1 = makeWord("w1", "alpha");
    const w2 = makeWord("w2", "beta");
    const rev0 = quizSessionRevision.value;
    initQuizSession({
      deckId: "challenge_100",
      deckTotal: 100,
      masteredBefore: 0,
      wordIds: ["w1", "w2"],
      words: [w1, w2],
      progress: [],
    });
    expect(quizSessionRevision.value).toBeGreaterThan(rev0);
    expect(getCurrentQueueEntry()?.wordId).toBe("w1");

    const done = advanceQuizIndex();
    expect(done).toBe(false);
    expect(getCurrentQueueEntry()?.wordId).toBe("w2");
    expect(getQueueProgress().current).toBe(2);
  });

  it("复测插入队列时进度分母保持锁定", () => {
    const w1 = makeWord("w1", "alpha");
    const w2 = makeWord("w2", "beta");
    initQuizSession({
      deckId: "challenge_100",
      deckTotal: 100,
      masteredBefore: 0,
      wordIds: ["w1", "w2"],
      words: [w1, w2],
      progress: [],
    });
    expect(getQueueProgress()).toEqual({ current: 1, total: 2, retestExtra: 0 });
    requeueWordById("w1");
    expect(getQueueProgress()).toEqual({ current: 1, total: 2, retestExtra: 0 });
    advanceQuizIndex();
    expect(getQueueProgress()).toEqual({ current: 2, total: 2, retestExtra: 0 });
  });
});

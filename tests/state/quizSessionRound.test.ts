import { describe, expect, it } from "vitest";
import { makeWord } from "../core/helpers";
import {
  advanceQuizIndex,
  enqueueIdempotentRetest,
  getCurrentQueueEntry,
  getQueueProgress,
  getQuizSession,
  initQuizSession,
  noteSessionCorrect,
  replenishSessionUnconfirmed,
} from "@/state/quizSession";
import { clearQuizUndoStack } from "@/state/quizUndoStack";

describe("quizSession round completion", () => {
  it("队列耗尽但组内词未全确认时自动补测", () => {
    clearQuizUndoStack();
    const w1 = makeWord("w1", "a");
    const w2 = makeWord("w2", "b");
    initQuizSession({
      deckId: "challenge_100",
      deckTotal: 100,
      masteredBefore: 0,
      wordIds: ["w1", "w2"],
      words: [w1, w2],
      progress: [],
    });
    noteSessionCorrect("w1");
    expect(advanceQuizIndex()).toBe(false);
    expect(getCurrentQueueEntry()?.wordId).toBe("w2");
    expect(advanceQuizIndex()).toBe(false);
    expect(getCurrentQueueEntry()?.wordId).toBe("w2");
    const sess = getQuizSession();
    expect(sess?.queue.length).toBe(3);
    noteSessionCorrect("w2");
    expect(advanceQuizIndex()).toBe(true);
    expect(replenishSessionUnconfirmed()).toBe(false);
  });

  it("getQueueProgress：重测溢出时返回 retestExtra，current 封顶 total", () => {
    clearQuizUndoStack();
    const w1 = makeWord("w1", "a");
    const w2 = makeWord("w2", "b");
    initQuizSession({
      deckId: "challenge_100",
      deckTotal: 100,
      masteredBefore: 0,
      wordIds: ["w1", "w2"],
      words: [w1, w2],
      progress: [],
    });
    // 本组初始 2 词，index=0 → current=1/2，无溢出
    expect(getQueueProgress()).toEqual({
      current: 1,
      total: 2,
      retestExtra: 0,
    });
    // 插入 1 个重测词，推进到第 3 题（index=2）
    enqueueIdempotentRetest("w1");
    advanceQuizIndex(); // index 0→1
    advanceQuizIndex(); // index 1→2（重测词）
    expect(getQueueProgress()).toEqual({
      current: 2,
      total: 2,
      retestExtra: 1,
    });
  });
});
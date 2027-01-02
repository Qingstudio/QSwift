import { describe, expect, it } from "vitest";
import { makeWord } from "../core/helpers";
import {
  advanceQuizIndex,
  getCurrentQueueEntry,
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
});
import { describe, expect, it, vi } from "vitest";
import {
  createQuizAnswerClock,
  elapsedAnswerMs,
  markBlindSpellingRevealed,
  markRecallOptionsRevealed,
  pauseQuizClock,
  resumeQuizClock,
  startQuizClock,
} from "@/utils/quizAnswerClock";

describe("quizAnswerClock", () => {
  it("扣除暂停时间", () => {
    const c = createQuizAnswerClock(1);
    startQuizClock(c, 0);
    pauseQuizClock(c, 1000);
    resumeQuizClock(c, 11_000);
    expect(elapsedAnswerMs(c, 12_000)).toBe(2000);
  });

  it("回忆模式只计揭开选项后耗时", () => {
    const c = createQuizAnswerClock(1);
    startQuizClock(c, 0);
    markRecallOptionsRevealed(c, 5000);
    expect(
      elapsedAnswerMs(c, 5010, { recallBeforeOptions: true })
    ).toBe(10);
    expect(elapsedAnswerMs(c, 5010, { recallBeforeOptions: false })).toBe(5010);
  });

  it("设置弹层暂停期间不计入有效反应", () => {
    vi.useFakeTimers();
    const c = createQuizAnswerClock(1);
    startQuizClock(c, 0);
    pauseQuizClock(c, 100);
    vi.advanceTimersByTime(10_000);
    resumeQuizClock(c, 10_100);
    expect(elapsedAnswerMs(c, 10_120)).toBe(120);
    vi.useRealTimers();
  });

  it("盲听模式：仅统计掀开拼写后的耗时", () => {
    const c = createQuizAnswerClock(1);
    startQuizClock(c, 0);
    // 用户听音频、想了 8 秒才掀开拼写
    markBlindSpellingRevealed(c, 8000);
    // 掀开后 500ms 作答
    expect(elapsedAnswerMs(c, 8500, { blindListen: true })).toBe(500);
    // 不开盲听选项时仍从起钟起算
    expect(elapsedAnswerMs(c, 8500)).toBe(8500);
  });
});
import { describe, expect, it } from "vitest";
import {
  blocksDirectOptionPick,
  isQuizJudgmentLocked,
  optionsRevealOnRecallToggle,
} from "@/utils/quizRecallGate";

describe("quizRecallGate", () => {
  it("判题锁与回忆遮罩分离", () => {
    expect(isQuizJudgmentLocked("unanswered", false)).toBe(false);
    expect(blocksDirectOptionPick(true, false, false)).toBe(true);
    expect(blocksDirectOptionPick(true, false, false)).toBe(true);
    expect(blocksDirectOptionPick(false, false, false)).toBe(false);
    expect(blocksDirectOptionPick(true, true, false)).toBe(false);
  });

  it("关闭回忆时未答题应揭开选项", () => {
    expect(optionsRevealOnRecallToggle(false, "unanswered")).toBe(true);
    expect(optionsRevealOnRecallToggle(true, "unanswered")).toBe(false);
    expect(optionsRevealOnRecallToggle(false, "correct")).toBe(null);
  });
});
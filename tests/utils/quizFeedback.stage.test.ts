import { describe, expect, it } from "vitest";
import { buildWordStageFeedbackLine } from "@/utils/quizFeedback";
import type { QuizAnswerResult } from "@/core/types";

function result(
  partial: Partial<QuizAnswerResult> & Pick<QuizAnswerResult, "isCorrect">
): QuizAnswerResult {
  return {
    wordId: "w",
    isFastValid: false,
    isCooldownBlocked: false,
    promotedToPool1: false,
    justGraduated: false,
    newValidHits: 0,
    newPool: 3,
    requeueInSession: false,
    softBumpedToPool2: false,
    ...partial,
  };
}

describe("buildWordStageFeedbackLine", () => {
  it("答错不展示命中类文案", () => {
    const line = buildWordStageFeedbackLine({
      result: result({ isCorrect: false }),
      isRetest: false,
      usedHint: false,
      isGiveUp: false,
      requeueScheduled: true,
      isStarred: false,
    });
    expect(line).toContain("答错");
    expect(line).not.toMatch(/已掌握|已命中|答对/);
  });

  it("放弃揭示按提示不计次", () => {
    const line = buildWordStageFeedbackLine({
      result: result({ isCorrect: false }),
      isRetest: false,
      usedHint: false,
      isGiveUp: true,
      requeueScheduled: false,
      isStarred: false,
    });
    expect(line).toBe("已用提示 · 本次不计");
  });

  it("快答 1/2", () => {
    const line = buildWordStageFeedbackLine({
      result: result({
        isCorrect: true,
        isFastValid: true,
        newValidHits: 1,
        newPool: 2,
      }),
      isRetest: false,
      usedHint: false,
      isGiveUp: false,
      requeueScheduled: false,
      isStarred: false,
    });
    expect(line).toContain("1/2");
  });
});
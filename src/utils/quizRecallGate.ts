import type { QuizAnswerPhase } from "@/utils/quizOptionVisual";

/** 已提交、极速高亮或反馈中：禁止再次判题 */
export function isQuizJudgmentLocked(
  answerPhase: QuizAnswerPhase,
  fastHighlight: boolean
): boolean {
  return answerPhase !== "unanswered" || fastHighlight;
}

/** 回忆遮罩未揭开时仅阻止直接点选/数字键选答案，不阻止模糊/放弃 */
export function blocksDirectOptionPick(
  recallEnabled: boolean,
  optionsRevealed: boolean,
  judgmentLocked: boolean
): boolean {
  return judgmentLocked || (recallEnabled && !optionsRevealed);
}

export function optionsRevealOnRecallToggle(
  recallEnabled: boolean,
  answerPhase: QuizAnswerPhase
): boolean | null {
  if (answerPhase !== "unanswered") {
    return null;
  }
  return !recallEnabled;
}
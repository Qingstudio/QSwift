export type QuizAnswerPhase = "unanswered" | "correct" | "wrong" | "hinted";

export type OptionVisualRole =
  | "default"
  | "picked-correct"
  | "picked-wrong"
  | "reveal-correct"
  | "muted";

export function resolveOptionVisual(
  index: number,
  phase: QuizAnswerPhase,
  selectedIndex: number | null,
  options: readonly { isCorrect: boolean }[]
): OptionVisualRole {
  if (phase === "unanswered") {
    return "default";
  }
  const opt = options[index];
  if (!opt) {
    return "muted";
  }
  const selected = selectedIndex === index;

  if (phase === "correct") {
    if (selected && opt.isCorrect) {
      return "picked-correct";
    }
    return "muted";
  }

  if (opt.isCorrect) {
    return "reveal-correct";
  }
  if (phase === "wrong" && selected) {
    return "picked-wrong";
  }
  return "muted";
}

/** @deprecated 使用 quizOptionLayout.statusPillSafeForPhase */
export function statusPillForPhase(phase: QuizAnswerPhase): string {
  switch (phase) {
    case "correct":
      return "✓ 已命中";
    case "wrong":
      return "✕ 已纠错";
    case "hinted":
      return "已揭示正解";
    default:
      return "";
  }
}

/** 任意反馈态下是否允许显示「已命中/答对」类文案 */
export function showsHitSuccessCopy(
  phase: QuizAnswerPhase,
  states: readonly string[]
): boolean {
  if (phase !== "correct") {
    return false;
  }
  return states.some((s) => s === "correct");
}
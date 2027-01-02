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

export function statusPillForPhase(phase: QuizAnswerPhase): string {
  switch (phase) {
    case "correct":
      return "✓ 已命中";
    case "wrong":
      return "✕ 已纠错";
    case "hinted":
      return "已看提示";
    default:
      return "";
  }
}
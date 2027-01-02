import type { StorageRoot, WordItem } from "@/core/types";
import type { OptionVisualRole } from "@/utils/quizOptionVisual";

export type QuizOptionLayout = "list" | "grid";

export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

/** 答题反馈态的展示语义（视图无关） */
export type OptionDisplayState =
  | "default"
  | "correct"
  | "wrong"
  | "muted";

export function normalizeQuizOptionLayout(
  value: QuizOptionLayout | undefined
): QuizOptionLayout {
  return value === "grid" ? "grid" : "list";
}

export function quizOptionLayoutFromSettings(
  settings: StorageRoot["settings"] | undefined
): QuizOptionLayout {
  return normalizeQuizOptionLayout(settings?.quizOptionLayout);
}

export function resolveOptionDisplayState(
  role: OptionVisualRole
): OptionDisplayState {
  switch (role) {
    case "picked-correct":
    case "reveal-correct":
      return "correct";
    case "picked-wrong":
      return "wrong";
    case "muted":
      return "muted";
    default:
      return "default";
  }
}

/** 从当前词包建立「完整释义 -> 英文原词」索引，用于列表反馈态展示混淆词 */
export function buildMeaningToWordIndex(
  words: readonly Pick<WordItem, "word" | "meaning">[]
): Map<string, string> {
  const map = new Map<string, string>();
  for (const w of words) {
    const key = w.meaning.trim();
    if (key && !map.has(key)) {
      map.set(key, w.word.trim());
    }
  }
  return map;
}

/** 优先精确匹配释义，其次忽略词性前缀匹配 */
export function lookupDistractorWord(
  raw: string,
  index: Map<string, string>
): string {
  const exact = index.get(raw.trim());
  if (exact) return exact;
  const trimmed = raw.trim().replace(/^[a-z]+\.\s*/i, "");
  if (!trimmed) return "";
  for (const [meaning, word] of index) {
    const normalized = meaning.replace(/^[a-z]+\.\s*/i, "");
    if (normalized === trimmed) return word;
  }
  return "";
}

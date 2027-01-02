import type { VocabStudySession } from "@/core/studySessionTypes";
import type { QuizSessionStats } from "@/state/quizSession";

let pinned: {
  stats: QuizSessionStats;
  session: VocabStudySession | null;
} | null = null;

export function pinBattleReport(
  stats: QuizSessionStats,
  session: VocabStudySession | null
): void {
  pinned = { stats: { ...stats, groupWordIds: [...stats.groupWordIds] }, session };
}

export function getPinnedBattleReport(): typeof pinned {
  return pinned;
}

export function clearPinnedBattleReport(): void {
  pinned = null;
}
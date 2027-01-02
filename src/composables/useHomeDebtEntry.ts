import { computed, type Ref } from "vue";
import { getProgressEntry } from "@/core/progress";
import type { GroupCheckpoint } from "@/core/groupCheckpoint";
import type { StorageRoot, WordItem } from "@/core/types";
import {
  buildDailyDebtSummary,
  progressEntriesForDeck,
} from "@/core/scheduler";
import { getActiveGroup } from "@/state/activeGroup";
import { countDebtQueueRemaining, exportQuizSessionState } from "@/state/quizSession";

export function useHomeDebtEntry(params: {
  root: Ref<StorageRoot | null | undefined>;
  words: Ref<WordItem[]>;
  nowMs: Ref<number>;
  checkpoint: Ref<GroupCheckpoint | null>;
}) {
  const debtSummary = computed(() => {
    const r = params.root.value;
    const words = params.words.value;
    if (!r || words.length === 0) {
      return {
        todayCount: 0,
        totalDebt: 0,
        deferredCount: 0,
        todayWordIds: [] as string[],
      };
    }
    const entries = progressEntriesForDeck(words, (id) =>
      getProgressEntry(r.progress, id)
    );
    const raw = buildDailyDebtSummary(entries, params.nowMs.value, {
      dailyDebtCap: r.settings.groupSize,
      batchSize: r.settings.groupSize,
    });
    return {
      todayCount: raw.queue.length,
      totalDebt: raw.totalOverdueCount,
      deferredCount: raw.deferredCount,
      todayWordIds: raw.queue.map((item) => item.wordId),
    };
  });

  const resumeDebtQuiz = computed(() => {
    const active = getActiveGroup();
    if (active?.flowKind !== "debt") {
      return null;
    }
    const cp = params.checkpoint.value;
    if (
      cp &&
      (cp.phase === "quiz" || cp.phase === "quiz-feedback") &&
      cp.activeGroup.flowKind === "debt"
    ) {
      const remaining = exportQuizSessionState()
        ? countDebtQueueRemaining()
        : active.wordIds.length;
      return { wordIds: active.wordIds, remaining };
    }
    const quiz = exportQuizSessionState();
    if (quiz?.flowKind === "debt") {
      return {
        wordIds: active.wordIds,
        remaining: countDebtQueueRemaining(),
      };
    }
    return null;
  });

  return { debtSummary, resumeDebtQuiz };
}
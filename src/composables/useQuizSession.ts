import { computed } from "vue";
import { isLongReviewEnabled } from "@/core/longReview";
import { buildFreeBrushBatch } from "@/core/scheduler";
import type { StudyFlowKind } from "@/core/flowKind";
import type { StorageRoot, WordItem } from "@/core/types";
import { getActiveGroup, setActiveGroup } from "@/state/activeGroup";
import {
  countDebtQueueRemaining,
  getCurrentQueueEntry,
  getQueueProgress,
  getQuizSession,
  initQuizSession,
  quizSessionRevision,
} from "@/state/quizSession";

export function useQuizSessionHeaderProgress() {
  const stepLabel = computed(() => {
    quizSessionRevision.value;
    const flow =
      getQuizSession()?.flowKind ?? getActiveGroup()?.flowKind ?? "classic";
    if (flow === "debt") {
      const remaining = countDebtQueueRemaining();
      if (remaining === 0) {
        return "";
      }
      return `剩 ${remaining} 词`;
    }
    if (!getCurrentQueueEntry()) {
      return "";
    }
    const { current, total, retestExtra } = getQueueProgress();
    if (total === 0) {
      return "";
    }
    return retestExtra > 0
      ? `${current}+${retestExtra} / ${total}`
      : `${current} / ${total}`;
  });

  const railPercent = computed(() => {
    quizSessionRevision.value;
    const flow =
      getQuizSession()?.flowKind ?? getActiveGroup()?.flowKind ?? "classic";
    if (flow === "debt") {
      const sess = getQueueProgress();
      const total = sess.total || 1;
      const remaining = countDebtQueueRemaining();
      const cleared = Math.max(0, total - remaining);
      return (cleared / total) * 100;
    }
    const { current, total } = getQueueProgress();
    if (total === 0) {
      return 0;
    }
    return (current / total) * 100;
  });

  return { stepLabel, railPercent };
}

export function startDebtQuizFlow(params: {
  root: StorageRoot;
  words: WordItem[];
  wordIds: string[];
  deckTotal: number;
  masteredBefore: number;
}): void {
  setActiveGroup({
    deckId: params.root.settings.deckId,
    mode: "all",
    wordIds: params.wordIds,
    flowKind: "debt",
    source: "home",
  });
  initQuizSession({
    deckId: params.root.settings.deckId,
    deckTotal: params.deckTotal,
    masteredBefore: params.masteredBefore,
    wordIds: params.wordIds,
    words: params.words,
    progress: params.root.progress,
    scheduleMode: "all",
    flowKind: "debt",
  });
}

export function startFreeBrushFromDebt(params: {
  root: StorageRoot;
  words: WordItem[];
  deckTotal: number;
  masteredBefore: number;
  now: number;
}): string[] {
  const longReviewExperiment = isLongReviewEnabled(params.root.settings);
  const wordIds = buildFreeBrushBatch({
    words: params.words,
    progress: params.root.progress,
    groupSize: params.root.settings.groupSize,
    now: params.now,
    longReviewExperiment,
  });
  setActiveGroup({
    deckId: params.root.settings.deckId,
    mode: "all",
    wordIds,
    flowKind: "free",
    source: "home",
  });
  initQuizSession({
    deckId: params.root.settings.deckId,
    deckTotal: params.deckTotal,
    masteredBefore: params.masteredBefore,
    wordIds,
    words: params.words,
    progress: params.root.progress,
    scheduleMode: "all",
    flowKind: "free",
  });
  return wordIds;
}

export function sessionFlowKind(): StudyFlowKind {
  return getQuizSession()?.flowKind ?? getActiveGroup()?.flowKind ?? "classic";
}
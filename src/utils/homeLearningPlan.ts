import { scheduleGroup } from "@/core";
import { isLongReviewEnabled } from "@/core/longReview";
import { getEffectivePool, getEffectiveValidHits } from "@/core/progress";
import type { ScheduleMode, ScheduleResult, StorageRoot, WordItem, WordProgress } from "@/core/types";
import type { GroupCheckpoint } from "@/core/groupCheckpoint";
import {
  countDistinctQueueRemaining,
  exportQuizSessionState,
  getCurrentQueueEntry,
  getQueueProgress,
} from "@/state/quizSession";
import type { ActiveGroupState } from "@/state/activeGroup";

export interface HomeGroupPlanBreakdown {
  reviewReady: number;
  newWords: number;
  spotCheck: number;
}

export interface HomeLearningPlan {
  primaryLabel: string;
  primaryMode: "continue-quiz" | "continue-list" | "start" | "empty";
  breakdown: HomeGroupPlanBreakdown;
  plannedCount: number;
  checkpointInvalidReason?: string;
}

function classifyWordForPlan(
  progress: WordProgress[],
  wordId: string
): "review" | "new" | "spot" {
  const pool = getEffectivePool(progress, wordId);
  const hits = getEffectiveValidHits(progress, wordId);
  if (pool === 1 && hits === 2) {
    return "spot";
  }
  if (pool === 2 || (pool === 1 && hits < 2)) {
    return "review";
  }
  return "new";
}

export function breakdownPlannedWordIds(
  progress: WordProgress[],
  wordIds: readonly string[]
): HomeGroupPlanBreakdown {
  let reviewReady = 0;
  let newWords = 0;
  let spotCheck = 0;
  for (const id of wordIds) {
    const kind = classifyWordForPlan(progress, id);
    if (kind === "spot") {
      spotCheck += 1;
    } else if (kind === "review") {
      reviewReady += 1;
    } else {
      newWords += 1;
    }
  }
  return { reviewReady, newWords, spotCheck };
}

export function formatHomeBreakdownLine(b: HomeGroupPlanBreakdown): string {
  return `可复习 ${b.reviewReady} · 新词 ${b.newWords} · 已会抽查 ${b.spotCheck}`;
}

export function buildHomeLearningPlan(params: {
  root: StorageRoot;
  words: WordItem[];
  now: number;
  scheduleMode: ScheduleMode;
  activeGroup: ActiveGroupState | null;
  checkpoint: GroupCheckpoint | null;
  rotateExcludeWordIds: string[];
  /** 已算好的调度结果（mode/groupSize/rotate 与本函数内部调用一致时传入，免重复计算） */
  scheduled?: ScheduleResult;
}): HomeLearningPlan {
  const { root, words, now, scheduleMode, activeGroup, checkpoint, rotateExcludeWordIds, scheduled } =
    params;
  const longReviewExperiment = isLongReviewEnabled(root.settings);

  if (checkpoint) {
    const breakdown = breakdownPlannedWordIds(
      root.progress,
      checkpoint.activeGroup.wordIds
    );
    if (checkpoint.phase === "quiz" || checkpoint.phase === "quiz-feedback") {
      const progress = checkpoint.quizSession
        ? {
            current: (checkpoint.quizSession.index ?? 0) + 1,
            total: checkpoint.quizSession.initialGroupSize,
          }
        : getQueueProgress();
      // 仅当剩余队列里确有复测项（答错回炉/星标双验）时才标"继续复测"，
      // 不能把普通首答后剩余的新词误报成复测
      const retestLeft = checkpoint.quizSession
        ? countRetestRemainingFromCp(checkpoint)
        : 0;
      const label =
        retestLeft > 0
          ? `继续复测 · 剩 ${retestLeft} 词`
          : `继续学习 · 第 ${Math.min(progress.current, progress.total)}/${progress.total} 词`;
      return {
        primaryLabel: label,
        primaryMode: "continue-quiz",
        breakdown,
        plannedCount: checkpoint.activeGroup.wordIds.length,
      };
    }
    return {
      primaryLabel: `继续列表 · 剩 ${checkpoint.activeGroup.wordIds.length} 词`,
      primaryMode: "continue-list",
      breakdown,
      plannedCount: checkpoint.activeGroup.wordIds.length,
    };
  }

  const planned =
    scheduled ??
    scheduleGroup({
      words,
      progress: root.progress,
      mode: scheduleMode,
      groupSize: root.settings.groupSize,
      now,
      rotateExcludeWordIds,
      longReviewExperiment,
    });

  const breakdown = breakdownPlannedWordIds(root.progress, planned.wordIds);
  const plannedCount = planned.wordIds.length;

  if (plannedCount === 0) {
    return {
      primaryLabel: "暂无可学词",
      primaryMode: "empty",
      breakdown,
      plannedCount: 0,
    };
  }

  if (activeGroup?.wordIds.length) {
    const quizExport = exportQuizSessionState();
    if (quizExport) {
      const { current, total } = getQueueProgress();
      const retestLeft = countDistinctQueueRemaining();
      const entry = getCurrentQueueEntry();
      const label =
        retestLeft > 0 && entry?.isRetest
          ? `继续复测 · 剩 ${retestLeft} 词`
          : `继续学习 · 第 ${current}/${total} 词`;
      return {
        primaryLabel: label,
        primaryMode: "continue-quiz",
        breakdown: breakdownPlannedWordIds(root.progress, activeGroup.wordIds),
        plannedCount: activeGroup.wordIds.length,
      };
    }
    return {
      primaryLabel: `继续列表 · 剩 ${activeGroup.wordIds.length} 词`,
      primaryMode: "continue-list",
      breakdown: breakdownPlannedWordIds(root.progress, activeGroup.wordIds),
      plannedCount: activeGroup.wordIds.length,
    };
  }

  return {
    primaryLabel: `开始本组 ${plannedCount} 词`,
    primaryMode: "start",
    breakdown,
    plannedCount,
  };
}

/** 检查点队列中尚未确认、且标记为复测（答错回炉/星标双验）的去重词数 */
function countRetestRemainingFromCp(cp: GroupCheckpoint): number {
  const s = cp.quizSession;
  if (!s) {
    return 0;
  }
  const confirmed = new Set(s.sessionConfirmedIds);
  const seen = new Set<string>();
  let n = 0;
  for (let i = s.index; i < s.queue.length; i++) {
    const entry = s.queue[i];
    if (!entry.isRetest || confirmed.has(entry.wordId) || seen.has(entry.wordId)) {
      continue;
    }
    seen.add(entry.wordId);
    n += 1;
  }
  return n;
}
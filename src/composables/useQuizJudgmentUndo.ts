import { applyForgotRollback } from "@/core";
import { getProgressEntry } from "@/core/progress";
import { applyProgressChange } from "@/core/storage";
import type { ProgressSnapshot, WordProgress } from "@/core/types";
import { initAppStorage, saveAppStorageRoot } from "@/state/appStorage";
import {
  applyQuizUndoFrame,
  captureQuizQueueSnapshot,
  captureQuizSessionStatsSnapshot,
} from "@/state/quizSession";
import type { QuizJudgmentUndoFrame } from "@/state/quizUndoStack";
import {
  peekStudyAttemptMeta,
  undoStudyAttempt,
} from "@/state/studySessionRecorder";

export function buildQuizUndoFrame(params: {
  judgedWordId: string;
  progressBefore: ProgressSnapshot | null;
  hadSparseProgress: boolean;
}): QuizJudgmentUndoFrame | null {
  const q = captureQuizQueueSnapshot();
  const stats = captureQuizSessionStatsSnapshot();
  if (!q || !stats) {
    return null;
  }
  const studyPeek = peekStudyAttemptMeta(params.judgedWordId);
  return {
    index: q.index,
    queue: q.queue,
    judgedWordId: params.judgedWordId,
    progressBefore: params.progressBefore,
    hadSparseProgress: params.hadSparseProgress,
    stats,
    study: {
      attemptsBefore: studyPeek.attemptsBefore,
      firstOutcomeBefore: studyPeek.firstOutcomeBefore,
      touchedFirstOutcome: false,
    },
  };
}

export function markUndoFrameStudyTouched(frame: QuizJudgmentUndoFrame, wordId: string): void {
  const peek = peekStudyAttemptMeta(wordId);
  frame.study.touchedFirstOutcome =
    peek.attemptsBefore !== frame.study.attemptsBefore + 1 &&
    peek.firstOutcomeBefore !== frame.study.firstOutcomeBefore
      ? true
      : frame.study.attemptsBefore < peek.attemptsBefore;
}

export function restoreQuizJudgmentUndo(frame: QuizJudgmentUndoFrame): void {
  applyQuizUndoFrame(frame);
  const root = initAppStorage();
  const now = Date.now();
  const cur = getProgressEntry(root.progress, frame.judgedWordId);
  let nextRoot = root;

  if (frame.hadSparseProgress) {
    const filtered = root.progress.filter((p) => p.wordId !== frame.judgedWordId);
    if (filtered.length !== root.progress.length) {
      nextRoot = { ...root, progress: filtered, progressUpdatedAt: now };
    }
  } else if (frame.progressBefore && cur) {
    const rolled = applyForgotRollback(cur, frame.progressBefore);
    nextRoot = applyProgressChange(root, frame.judgedWordId, () => rolled, now);
  } else if (frame.progressBefore && !cur) {
    const snap = frame.progressBefore;
    const rebuilt: WordProgress = {
      wordId: frame.judgedWordId,
      pool: snap.pool,
      validHits: snap.validHits,
      lastValidHitAt: snap.lastValidHitAt,
      isStarred: false,
      isMasteredManual: snap.isMasteredManual,
      reviewCount: 0,
      updatedAt: now,
      deviceId: root.deviceId,
    };
    nextRoot = applyProgressChange(root, frame.judgedWordId, () => rebuilt, now);
  }

  saveAppStorageRoot(nextRoot);
  undoStudyAttempt(frame.judgedWordId, frame.study);
}
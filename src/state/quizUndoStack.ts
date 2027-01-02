import { ref } from "vue";
import type { ProgressSnapshot } from "@/core/types";
import type { StudyFirstOutcome } from "@/core/studySessionTypes";
import type { QuizQueueEntry } from "./quizSession";

export const quizUndoRevision = ref(0);

function touchUndo(): void {
  quizUndoRevision.value += 1;
}

/** 单次判定前的可恢复快照（组内操作历史栈的一项） */
export interface QuizJudgmentUndoFrame {
  index: number;
  queue: QuizQueueEntry[];
  judgedWordId: string;
  progressBefore: ProgressSnapshot | null;
  hadSparseProgress: boolean;
  stats: {
    promoCount: number;
    promoWordIds: string[];
    consolidateIds: string[];
    sessionConfirmedIds: string[];
    groupWrongIds: string[];
  };
  study: {
    attemptsBefore: number;
    firstOutcomeBefore?: StudyFirstOutcome;
    touchedFirstOutcome: boolean;
  };
}

const stack: QuizJudgmentUndoFrame[] = [];

export function clearQuizUndoStack(): void {
  stack.length = 0;
  touchUndo();
}

export function pushQuizUndoFrame(frame: QuizJudgmentUndoFrame): void {
  stack.push(frame);
  touchUndo();
}

export function peekQuizUndoFrame(): QuizJudgmentUndoFrame | null {
  return stack.length > 0 ? stack[stack.length - 1]! : null;
}

export function popQuizUndoFrame(): QuizJudgmentUndoFrame | null {
  const frame = stack.pop() ?? null;
  if (frame) {
    touchUndo();
  }
  return frame;
}

export function canQuizUndo(): boolean {
  return stack.length > 0;
}
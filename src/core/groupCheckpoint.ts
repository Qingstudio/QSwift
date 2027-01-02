import type { StudyFlowKind } from "./flowKind";
import type { StorageRoot, WordItem } from "./types";
import type { ScheduleMode } from "./types";
import type { StorageIO } from "./storage";

export type GroupCheckpointReportSlice =
  | "group_all"
  | "group_mastered"
  | "group_consolidate"
  | "group_fresh"
  | "group_starred"
  | "deck_all_sorted";

export const GROUP_CHECKPOINT_KEY = "vocab_group_checkpoint";
export const GROUP_CHECKPOINT_VERSION = 1;

export type GroupCheckpointPhase =
  | "list"
  | "quiz"
  | "quiz-feedback";

export interface SerializedQuizQueueEntry {
  wordId: string;
  isRetest: boolean;
  starPassesRemaining: number;
}

export interface SerializedStudyAgg {
  wordId: string;
  attempts: number;
  firstOutcome?: "correct" | "incorrect";
}

export interface GroupCheckpointPracticeScope {
  kind: "browse-filter" | "first-wrong";
  starredOnly?: boolean;
  query?: string;
  statusFilter?: string;
  orderedCandidateIds: string[];
  consumedIds?: string[];
  firstWrongWordIds?: string[];
  parentStudySessionId?: string;
}

export interface GroupCheckpointActiveGroup {
  deckId: string;
  mode: ScheduleMode;
  wordIds: string[];
  flowKind?: StudyFlowKind;
  source?: "home" | "report";
  reportSlice?: GroupCheckpointReportSlice;
  practiceScope?: GroupCheckpointPracticeScope;
}

export interface GroupCheckpointQuizSession {
  deckId: string;
  deckTotal: number;
  masteredBefore: number;
  initialGroupSize: number;
  groupWordIds: string[];
  reportAnchorGroupWordIds?: string[];
  reportAnchorPromoWordIds?: string[];
  scheduleMode: ScheduleMode;
  flowKind?: StudyFlowKind;
  queue: SerializedQuizQueueEntry[];
  index: number;
  rhythm: "reinforce" | "fast";
  promoCount: number;
  promoWordIds: string[];
  consolidateIds: string[];
  groupStarredIds: string[];
  sessionConfirmedIds: string[];
  groupWrongIds: string[];
}

export interface SerializedQuizOption {
  text: string;
  isCorrect: boolean;
}

export interface GroupCheckpointQuizUi {
  answerPhase: "unanswered" | "correct" | "wrong" | "hinted";
  selectedIndex: number | null;
  hintUsed: boolean;
  optionsRevealed: boolean;
  wordFaceRevealed: boolean;
  blindHintStep: number;
  stageFeedbackLine: string;
  judgmentSeq: number;
  lastJudgedWordId?: string;
  pausedElapsedMs?: number;
  /** 作答态选项快照：恢复时按此重建选项，避免重洗牌后 selectedIndex 错位 */
  options?: SerializedQuizOption[];
}

export interface GroupCheckpoint {
  version: typeof GROUP_CHECKPOINT_VERSION;
  savedAt: number;
  phase: GroupCheckpointPhase;
  progressUpdatedAt: number;
  settingsUpdatedAt: number;
  deckPackFingerprint: string;
  activeGroup: GroupCheckpointActiveGroup;
  quizSession?: GroupCheckpointQuizSession;
  studyStartedAt?: number;
  studyGroupWordIds?: string[];
  studyAgg?: SerializedStudyAgg[];
  /** 会话累计的后台暂停毫秒（恢复后不计入学习耗时） */
  studyPausedMsAccum?: number;
  quizUi?: GroupCheckpointQuizUi;
  /** 子轮首错专练：保留原战报 id，不重复结算 */
  anchorStudySessionId?: string;
}

export function deckPackFingerprint(words: WordItem[]): string {
  if (words.length === 0) {
    return "empty";
  }
  const first = words[0].id;
  const last = words[words.length - 1].id;
  return `${words.length}:${first}:${last}`;
}

export function parseGroupCheckpoint(raw: string | null): GroupCheckpoint | null {
  if (!raw) {
    return null;
  }
  try {
    const data = JSON.parse(raw) as GroupCheckpoint;
    if (data?.version !== GROUP_CHECKPOINT_VERSION) {
      return null;
    }
    if (!data.activeGroup?.deckId || !Array.isArray(data.activeGroup.wordIds)) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function loadGroupCheckpoint(io: StorageIO): GroupCheckpoint | null {
  return parseGroupCheckpoint(io.get(GROUP_CHECKPOINT_KEY));
}

export function saveGroupCheckpoint(io: StorageIO, cp: GroupCheckpoint): void {
  io.set(GROUP_CHECKPOINT_KEY, JSON.stringify(cp));
}

export function clearGroupCheckpoint(io: StorageIO): void {
  io.set(GROUP_CHECKPOINT_KEY, "");
}

export type CheckpointValidation =
  | { ok: true }
  | { ok: false; reason: string };

export function validateGroupCheckpoint(params: {
  cp: GroupCheckpoint;
  root: StorageRoot;
  words: WordItem[];
}): CheckpointValidation {
  const { cp, root, words } = params;
  if (root.settings.deckId !== cp.activeGroup.deckId) {
    return { ok: false, reason: "deck_mismatch" };
  }
  if (deckPackFingerprint(words) !== cp.deckPackFingerprint) {
    return { ok: false, reason: "pack_changed" };
  }
  const wordSet = new Set(words.map((w) => w.id));
  for (const id of cp.activeGroup.wordIds) {
    if (!wordSet.has(id)) {
      return { ok: false, reason: "missing_word" };
    }
  }
  if (cp.quizSession) {
    for (const id of cp.quizSession.groupWordIds) {
      if (!wordSet.has(id)) {
        return { ok: false, reason: "missing_quiz_word" };
      }
    }
  }
  if (
    root.progressUpdatedAt < cp.progressUpdatedAt &&
    cp.phase === "quiz-feedback" &&
    cp.quizUi?.lastJudgedWordId
  ) {
    const judged = cp.quizUi.lastJudgedWordId;
    const entry = root.progress.find((p) => p.wordId === judged);
    if (!entry || entry.updatedAt < cp.progressUpdatedAt) {
      return { ok: false, reason: "progress_rolled_back" };
    }
  }
  return { ok: true };
}
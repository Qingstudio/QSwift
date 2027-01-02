import {
  clearGroupCheckpoint,
  deckPackFingerprint,
  loadGroupCheckpoint,
  saveGroupCheckpoint,
  validateGroupCheckpoint,
  type GroupCheckpoint,
  type GroupCheckpointActiveGroup,
  type GroupCheckpointQuizUi,
} from "@/core/groupCheckpoint";
import type { StorageIO } from "@/core/storage";
import type { StorageRoot } from "@/core/types";
import type { WordItem } from "@/core/types";
import {
  getActiveGroup,
  setActiveGroup,
  type ActiveGroupState,
  type PracticeScope,
} from "@/state/activeGroup";
import {
  exportQuizSessionState,
  restoreQuizSessionFromExport,
  type ExportedQuizSession,
} from "@/state/quizSession";
import {
  exportStudyRecorderState,
  restoreStudyRecorderState,
} from "@/state/studySessionRecorder";
import { flushAppStorage } from "@/state/appStorage";

function scopeToCp(scope: PracticeScope | undefined): GroupCheckpoint["activeGroup"]["practiceScope"] {
  if (!scope) {
    return undefined;
  }
  return {
    kind: scope.kind,
    starredOnly: scope.starredOnly,
    query: scope.query,
    statusFilter: scope.statusFilter,
    orderedCandidateIds: [...scope.orderedCandidateIds],
    consumedIds: scope.consumedIds ? [...scope.consumedIds] : undefined,
    firstWrongWordIds: scope.firstWrongWordIds
      ? [...scope.firstWrongWordIds]
      : undefined,
    parentStudySessionId: scope.parentStudySessionId,
  };
}

function scopeFromCp(
  cp?: GroupCheckpoint["activeGroup"]["practiceScope"]
): PracticeScope | undefined {
  if (!cp) {
    return undefined;
  }
  if (cp.kind === "first-wrong") {
    return {
      kind: "first-wrong",
      starredOnly: false,
      query: "",
      statusFilter: "",
      orderedCandidateIds: [...cp.orderedCandidateIds],
      consumedIds: cp.consumedIds ? [...cp.consumedIds] : undefined,
      firstWrongWordIds: cp.firstWrongWordIds ? [...cp.firstWrongWordIds] : undefined,
      parentStudySessionId: cp.parentStudySessionId,
    };
  }
  return {
    kind: "browse-filter",
    starredOnly: cp.starredOnly ?? false,
    query: cp.query ?? "",
    statusFilter: cp.statusFilter ?? "",
    orderedCandidateIds: [...cp.orderedCandidateIds],
    consumedIds: cp.consumedIds ? [...cp.consumedIds] : undefined,
  };
}

function activeToCp(group: ActiveGroupState): GroupCheckpointActiveGroup {
  return {
    deckId: group.deckId,
    mode: group.mode,
    wordIds: [...group.wordIds],
    flowKind: group.flowKind,
    source: group.source,
    reportSlice: group.reportSlice,
    practiceScope: scopeToCp(group.practiceScope),
  };
}

function activeFromCp(cp: GroupCheckpointActiveGroup): ActiveGroupState {
  return {
    deckId: cp.deckId,
    mode: cp.mode,
    wordIds: [...cp.wordIds],
    flowKind: cp.flowKind,
    source: cp.source,
    reportSlice: cp.reportSlice,
    practiceScope: scopeFromCp(cp.practiceScope),
  };
}

function quizToCp(data: ExportedQuizSession): GroupCheckpoint["quizSession"] {
  return {
    ...data,
    queue: data.queue.map((e) => ({ ...e })),
  };
}

export function readValidCheckpoint(params: {
  io: StorageIO;
  root: StorageRoot;
  words: WordItem[];
}): GroupCheckpoint | null {
  const cp = loadGroupCheckpoint(params.io);
  if (!cp) {
    return null;
  }
  const v = validateGroupCheckpoint({ cp, root: params.root, words: params.words });
  if (!v.ok) {
    clearGroupCheckpoint(params.io);
    return null;
  }
  return cp;
}

export function writeGroupCheckpoint(params: {
  io: StorageIO;
  root: StorageRoot;
  words: WordItem[];
  phase: GroupCheckpoint["phase"];
  quizUi?: GroupCheckpointQuizUi;
  anchorStudySessionId?: string;
}): void {
  const group = getActiveGroup();
  if (!group) {
    clearGroupCheckpoint(params.io);
    return;
  }
  // checkpoint 校验依赖磁盘上的 root（progressUpdatedAt 比对），
  // 先把节流中的进度写盘，保证检查点与 root 落盘状态一致
  flushAppStorage();
  const quiz = exportQuizSessionState();
  const study = exportStudyRecorderState();
  const cp: GroupCheckpoint = {
    version: 1,
    savedAt: Date.now(),
    phase: params.phase,
    progressUpdatedAt: params.root.progressUpdatedAt,
    settingsUpdatedAt: params.root.settingsUpdatedAt,
    deckPackFingerprint: deckPackFingerprint(params.words),
    activeGroup: activeToCp(group),
    anchorStudySessionId: params.anchorStudySessionId,
  };
  if (quiz) {
    cp.quizSession = quizToCp(quiz);
  }
  if (study) {
    cp.studyStartedAt = study.startedAt;
    cp.studyGroupWordIds = study.groupWordIds;
    cp.studyAgg = study.agg.map((row) => ({ ...row }));
    cp.studyPausedMsAccum = study.pausedMsAccum ?? 0;
  }
  if (params.quizUi) {
    cp.quizUi = params.quizUi;
  }
  saveGroupCheckpoint(params.io, cp);
}

export function restoreGroupCheckpoint(
  cp: GroupCheckpoint,
  words: WordItem[]
): boolean {
  setActiveGroup(activeFromCp(cp.activeGroup));
  if (cp.quizSession) {
    restoreQuizSessionFromExport(
      {
        ...cp.quizSession,
        // 旧版本检查点无 flowKind 字段，回填 classic（与 quizSession.ts 载入约定一致）
        flowKind: cp.quizSession.flowKind ?? "classic",
        queue: cp.quizSession.queue.map((e) => ({ ...e })),
      },
      words
    );
  }
  if (cp.studyStartedAt != null && cp.studyGroupWordIds && cp.studyAgg) {
    restoreStudyRecorderState({
      startedAt: cp.studyStartedAt,
      groupWordIds: cp.studyGroupWordIds,
      agg: cp.studyAgg.map((row) => ({ ...row })),
      pausedMsAccum: cp.studyPausedMsAccum ?? 0,
    });
  }
  return true;
}

export function discardGroupCheckpoint(io: StorageIO): void {
  clearGroupCheckpoint(io);
}
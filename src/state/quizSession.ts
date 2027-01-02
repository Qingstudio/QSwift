import { ref } from "vue";
import type { StudyFlowKind } from "@/core/flowKind";
import type { WordItem, WordProgress } from "@/core/types";
import { getProgressEntry } from "@/core/progress";
import type { PracticeScope } from "./activeGroup";
import type { QuizJudgmentUndoFrame } from "./quizUndoStack";

export type QuizRhythm = "reinforce" | "fast";

export interface QuizQueueEntry {
  wordId: string;
  isRetest: boolean;
  starPassesRemaining: number;
}

export interface QuizSessionStats {
  promoCount: number;
  consolidateCount: number;
  starredCount: number;
  masteredTotal: number;
  masteredBefore: number;
  deckTotal: number;
  groupSize: number;
  deckId: string;
  scheduleMode: import("@/core/types").ScheduleMode;
  /** 本组词 id（战报平账与钻取基准，不因列表左滑补词而变） */
  groupWordIds: string[];
  promoWordIds: string[];
  /** 本组最后一题（自动进结算时可补测） */
  lastGroupWordId?: string;
  lastGroupWord?: string;
  practiceScope?: PracticeScope;
}

interface UnstableCapsuleTarget {
  wordId: string;
  word: string;
}

let unstableCapsuleTarget: UnstableCapsuleTarget | null = null;

interface QuizSessionState {
  deckId: string;
  deckTotal: number;
  masteredBefore: number;
  initialGroupSize: number;
  groupWordIds: string[];
  flowKind: StudyFlowKind;
  /** 战报补测时沿用原验收组的词 id 列表 */
  reportAnchorGroupWordIds?: string[];
  reportAnchorPromoWordIds?: string[];
  scheduleMode: import("@/core/types").ScheduleMode;
  queue: QuizQueueEntry[];
  index: number;
  rhythm: QuizRhythm;
  promoCount: number;
  promoWordIds: Set<string>;
  consolidateIds: Set<string>;
  groupStarredIds: Set<string>;
  wordsById: Map<string, WordItem>;
  /** 本轮验收中已答对（确认掌握）的组内词 id */
  sessionConfirmedIds: Set<string>;
  /** 首轮被判不认识/模糊等需回炉的词 */
  groupWrongIds: Set<string>;
}

let session: QuizSessionState | null = null;
let lastResult: QuizSessionStats | null = null;

/** 队列 index 等在模块内变更时，供 Vue 页面订阅刷新 */
export const quizSessionRevision = ref(0);

function touchQuizSession(): void {
  quizSessionRevision.value += 1;
}

export function initQuizSession(params: {
  deckId: string;
  deckTotal: number;
  masteredBefore: number;
  wordIds: string[];
  words: WordItem[];
  progress: WordProgress[];
  scheduleMode?: import("@/core/types").ScheduleMode;
  flowKind?: StudyFlowKind;
  /** 战报切片补测：保留原组词列表与累计 promo，用于结算平账 */
  reportAnchorGroupWordIds?: string[];
  reportAnchorPromoWordIds?: string[];
}): void {
  const wordsById = new Map(params.words.map((w) => [w.id, w]));
  const groupStarredIds = new Set<string>();
  const queue: QuizQueueEntry[] = params.wordIds.map((wordId) => {
    const starred = getProgressEntry(params.progress, wordId)?.isStarred ?? false;
    if (starred) {
      groupStarredIds.add(wordId);
    }
    return {
      wordId,
      isRetest: false,
      starPassesRemaining: starred ? 2 : 1,
    };
  });
  session = {
    deckId: params.deckId,
    deckTotal: params.deckTotal,
    masteredBefore: params.masteredBefore,
    initialGroupSize: params.wordIds.length,
    groupWordIds: [...params.wordIds],
    reportAnchorGroupWordIds: params.reportAnchorGroupWordIds,
    reportAnchorPromoWordIds: params.reportAnchorPromoWordIds,
    scheduleMode: params.scheduleMode ?? "all",
    flowKind: params.flowKind ?? "classic",
    queue,
    index: 0,
    rhythm: "reinforce",
    promoCount: 0,
    promoWordIds: new Set(),
    consolidateIds: new Set(),
    groupStarredIds,
    wordsById,
    sessionConfirmedIds: new Set(),
    groupWrongIds: new Set(),
  };
  lastResult = null;
  touchQuizSession();
}

function cloneQueue(queue: QuizQueueEntry[]): QuizQueueEntry[] {
  return queue.map((e) => ({ ...e }));
}

export function captureQuizSessionStatsSnapshot() {
  if (!session) {
    return null;
  }
  return {
    promoCount: session.promoCount,
    promoWordIds: [...session.promoWordIds],
    consolidateIds: [...session.consolidateIds],
    sessionConfirmedIds: [...session.sessionConfirmedIds],
    groupWrongIds: [...session.groupWrongIds],
  };
}

export function captureQuizQueueSnapshot(): { index: number; queue: QuizQueueEntry[] } | null {
  if (!session) {
    return null;
  }
  return { index: session.index, queue: cloneQueue(session.queue) };
}

export function applyQuizUndoFrame(frame: QuizJudgmentUndoFrame): void {
  if (!session) {
    return;
  }
  session.index = frame.index;
  session.queue = cloneQueue(frame.queue);
  session.promoCount = frame.stats.promoCount;
  session.promoWordIds = new Set(frame.stats.promoWordIds);
  session.consolidateIds = new Set(frame.stats.consolidateIds);
  session.sessionConfirmedIds = new Set(frame.stats.sessionConfirmedIds);
  session.groupWrongIds = new Set(frame.stats.groupWrongIds);
  touchQuizSession();
}

export function noteSessionCorrect(wordId: string): void {
  if (!session) {
    return;
  }
  session.sessionConfirmedIds.add(wordId);
  touchQuizSession();
}

export function noteSessionWrong(wordId: string, isFirstPass: boolean): void {
  if (!session || !isFirstPass) {
    return;
  }
  session.groupWrongIds.add(wordId);
  touchQuizSession();
}

/** 队列已到头但组内仍有词未在本轮答对：补入队尾继续测 */
export function replenishSessionUnconfirmed(): boolean {
  if (!session) {
    return false;
  }
  const missing = session.groupWordIds.filter(
    (id) => !session!.sessionConfirmedIds.has(id)
  );
  if (missing.length === 0) {
    return false;
  }
  for (const wordId of missing) {
    session.queue.push({
      wordId,
      isRetest: true,
      starPassesRemaining: 1,
    });
  }
  touchQuizSession();
  return true;
}

export function isSessionGroupFullyConfirmed(): boolean {
  if (!session) {
    return true;
  }
  return session.groupWordIds.every((id) => session!.sessionConfirmedIds.has(id));
}

export function getQuizSession(): QuizSessionState | null {
  return session;
}

export function toggleQuizRhythm(): QuizRhythm {
  if (!session) {
    return "reinforce";
  }
  session.rhythm = session.rhythm === "reinforce" ? "fast" : "reinforce";
  touchQuizSession();
  return session.rhythm;
}

export function setQuizRhythm(mode: QuizRhythm): void {
  if (!session || session.rhythm === mode) {
    return;
  }
  session.rhythm = mode;
  touchQuizSession();
}

export function getCurrentQueueEntry(): QuizQueueEntry | null {
  if (!session || session.index >= session.queue.length) {
    return null;
  }
  return session.queue[session.index];
}

/** 进度分母锁定为本组初始词数；超出部分作为重测溢出显示，避免"卡在 15/15"的错觉 */
/** 清偿流：尚未在本轮确认掌握的初始组内词数 */
export function countDebtQueueRemaining(): number {
  if (!session || session.flowKind !== "debt") {
    return 0;
  }
  let n = 0;
  for (const id of session.groupWordIds) {
    if (!session.sessionConfirmedIds.has(id)) {
      n += 1;
    }
  }
  return n;
}

export function getQueueProgress(): {
  current: number;
  total: number;
  /** 超出本组初始词数的重测词数量（>0 时进度条已到顶，后面是补测） */
  retestExtra: number;
} {
  if (!session) {
    return { current: 0, total: 0, retestExtra: 0 };
  }
  const total = session.initialGroupSize;
  const rawCurrent = session.index + 1;
  return {
    current: Math.min(rawCurrent, total),
    total,
    retestExtra: Math.max(0, rawCurrent - total),
  };
}

export function requeueWord(entry: QuizQueueEntry): void {
  requeueWordById(entry.wordId);
}

export function requeueWordById(wordId: string): void {
  void enqueueIdempotentRetest(wordId);
}

/** 同一词在本轮仅保留一个未来待测项 */
export function enqueueIdempotentRetest(wordId: string): boolean {
  if (!session) {
    return false;
  }
  const future = session.queue.slice(session.index + 1);
  if (future.some((e) => e.wordId === wordId)) {
    return false;
  }
  const starred = session.groupStarredIds.has(wordId);
  const current = getCurrentQueueEntry();
  const starRemaining =
    starred && current?.wordId === wordId
      ? Math.max(1, current.starPassesRemaining)
      : starred
        ? 2
        : 1;
  session.queue.push({
    wordId,
    isRetest: true,
    starPassesRemaining: starRemaining,
  });
  touchQuizSession();
  return true;
}

export function consumeStarPassAfterCorrect(wordId: string): void {
  const entry = getCurrentQueueEntry();
  if (!entry || entry.wordId !== wordId || entry.starPassesRemaining <= 1) {
    return;
  }
  entry.starPassesRemaining -= 1;
  touchQuizSession();
}

export function countDistinctQueueRemaining(): number {
  if (!session) {
    return 0;
  }
  const seen = new Set<string>();
  let n = 0;
  for (let i = session.index; i < session.queue.length; i++) {
    const id = session.queue[i].wordId;
    if (session.sessionConfirmedIds.has(id)) {
      continue;
    }
    if (!seen.has(id)) {
      seen.add(id);
      n += 1;
    }
  }
  return n;
}

export function setUnstableCapsuleTarget(wordId: string, word: string): void {
  unstableCapsuleTarget = { wordId, word };
  touchQuizSession();
}

export function peekUnstableCapsule(): UnstableCapsuleTarget | null {
  return unstableCapsuleTarget;
}

export function clearUnstableCapsule(): void {
  if (unstableCapsuleTarget) {
    unstableCapsuleTarget = null;
    touchQuizSession();
  }
}

export function recordAnswerStats(
  wordId: string,
  promotedToPool1: boolean,
  newValidHits: 0 | 1 | 2,
  newPool: 1 | 2 | 3,
  /**
   * 是否计入"本轮新进入跨轮巩固（1/2）"。
   * 调用方需排除：提示作答、冷却拦截、作答前已处于 1/2 等未发生状态迁移的情况。
   */
  countAsNewConsolidate: boolean = true
): void {
  if (!session) {
    return;
  }
  if (promotedToPool1) {
    session.promoCount += 1;
    session.promoWordIds.add(wordId);
  }
  if (countAsNewConsolidate && newValidHits === 1 && newPool === 2) {
    session.consolidateIds.add(wordId);
  }
}

export function undoPromoStat(wordId?: string): void {
  if (!session) {
    return;
  }
  if (wordId && session.promoWordIds.has(wordId)) {
    session.promoWordIds.delete(wordId);
    session.promoCount = Math.max(0, session.promoCount - 1);
    touchQuizSession();
    return;
  }
  session.promoCount = Math.max(0, session.promoCount - 1);
  touchQuizSession();
}

export function advanceQuizIndex(): boolean {
  if (!session) {
    return false;
  }
  session.index += 1;
  if (session.index >= session.queue.length) {
    replenishSessionUnconfirmed();
    if (session.index < session.queue.length) {
      touchQuizSession();
      return false;
    }
  }
  touchQuizSession();
  return session.index >= session.queue.length;
}

export function finishQuizSession(
  masteredTotal: number,
  lastWord?: { wordId: string; word: string },
  practiceScope?: PracticeScope
): QuizSessionStats {
  const stats: QuizSessionStats = {
    promoCount: session?.promoCount ?? 0,
    consolidateCount: session?.consolidateIds.size ?? 0,
    starredCount: session?.groupStarredIds.size ?? 0,
    masteredTotal,
    masteredBefore: session?.masteredBefore ?? masteredTotal,
    deckTotal: session?.deckTotal ?? 0,
    groupSize:
      session?.reportAnchorGroupWordIds?.length ??
      session?.initialGroupSize ??
      0,
    deckId: session?.deckId ?? "",
    scheduleMode: session?.scheduleMode ?? "all",
    groupWordIds:
      session?.reportAnchorGroupWordIds ?? session?.groupWordIds ?? [],
    promoWordIds: session
      ? [
          ...new Set([
            ...(session.reportAnchorPromoWordIds ?? []),
            ...session.promoWordIds,
          ]),
        ]
      : [],
    lastGroupWordId: lastWord?.wordId,
    lastGroupWord: lastWord?.word,
    practiceScope,
  };
  lastResult = stats;
  session = null;
  unstableCapsuleTarget = null;
  touchQuizSession();
  return stats;
}

export function getLastQuizResult(): QuizSessionStats | null {
  return lastResult;
}

export function getWordInSession(wordId: string): WordItem | undefined {
  return session?.wordsById.get(wordId);
}

export interface ExportedQuizSession {
  deckId: string;
  deckTotal: number;
  masteredBefore: number;
  initialGroupSize: number;
  groupWordIds: string[];
  reportAnchorGroupWordIds?: string[];
  reportAnchorPromoWordIds?: string[];
  scheduleMode: import("@/core/types").ScheduleMode;
  flowKind: StudyFlowKind;
  queue: QuizQueueEntry[];
  index: number;
  rhythm: QuizRhythm;
  promoCount: number;
  promoWordIds: string[];
  consolidateIds: string[];
  groupStarredIds: string[];
  sessionConfirmedIds: string[];
  groupWrongIds: string[];
}

export function exportQuizSessionState(): ExportedQuizSession | null {
  if (!session) {
    return null;
  }
  return {
    deckId: session.deckId,
    deckTotal: session.deckTotal,
    masteredBefore: session.masteredBefore,
    initialGroupSize: session.initialGroupSize,
    groupWordIds: [...session.groupWordIds],
    reportAnchorGroupWordIds: session.reportAnchorGroupWordIds,
    reportAnchorPromoWordIds: session.reportAnchorPromoWordIds,
    scheduleMode: session.scheduleMode,
    flowKind: session.flowKind,
    queue: cloneQueue(session.queue),
    index: session.index,
    rhythm: session.rhythm,
    promoCount: session.promoCount,
    promoWordIds: [...session.promoWordIds],
    consolidateIds: [...session.consolidateIds],
    groupStarredIds: [...session.groupStarredIds],
    sessionConfirmedIds: [...session.sessionConfirmedIds],
    groupWrongIds: [...session.groupWrongIds],
  };
}

export function restoreQuizSessionFromExport(
  data: ExportedQuizSession,
  words: WordItem[]
): void {
  const wordsById = new Map(words.map((w) => [w.id, w]));
  session = {
    deckId: data.deckId,
    deckTotal: data.deckTotal,
    masteredBefore: data.masteredBefore,
    initialGroupSize: data.initialGroupSize,
    groupWordIds: [...data.groupWordIds],
    reportAnchorGroupWordIds: data.reportAnchorGroupWordIds,
    reportAnchorPromoWordIds: data.reportAnchorPromoWordIds,
    scheduleMode: data.scheduleMode,
    flowKind: data.flowKind ?? "classic",
    queue: cloneQueue(data.queue),
    index: data.index,
    rhythm: data.rhythm,
    promoCount: data.promoCount,
    promoWordIds: new Set(data.promoWordIds),
    consolidateIds: new Set(data.consolidateIds),
    groupStarredIds: new Set(data.groupStarredIds),
    wordsById,
    sessionConfirmedIds: new Set(data.sessionConfirmedIds),
    groupWrongIds: new Set(data.groupWrongIds),
  };
  lastResult = null;
  unstableCapsuleTarget = null;
  touchQuizSession();
}
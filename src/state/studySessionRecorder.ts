import type {
  StudyFirstOutcome,
  StudySessionItem,
  VocabStudySession,
} from "@/core/studySessionTypes";

interface WordAttemptAgg {
  firstOutcome?: StudyFirstOutcome;
  attempts: number;
}

let startedAt: number | null = null;
let groupWordIds: string[] = [];
const agg = new Map<string, WordAttemptAgg>();
/** 已累计的后台/暂停时长（毫秒），finalize 时从墙钟差中扣除 */
let pausedMsAccum = 0;
/** 本次暂停起点；null 表示当前在前台计时 */
let pausedAt: number | null = null;

function randomSessionId(now: number): string {
  const cryptoObj =
    typeof globalThis !== "undefined"
      ? (globalThis as { crypto?: Crypto }).crypto
      : undefined;
  if (cryptoObj?.randomUUID) {
    return cryptoObj.randomUUID();
  }
  return `sess-${now}-${Math.random().toString(36).slice(2, 10)}`;
}

export function beginStudySessionRecording(
  wordIds: readonly string[],
  now: number = Date.now()
): void {
  startedAt = now;
  groupWordIds = [...wordIds];
  agg.clear();
  pausedMsAccum = 0;
  pausedAt = null;
  for (const id of wordIds) {
    agg.set(id, { attempts: 0 });
  }
}

/** 页面切后台/隐藏：暂停会话计时（重复调用安全） */
export function pauseStudySessionRecording(now: number = Date.now()): void {
  if (startedAt === null || pausedAt !== null) {
    return;
  }
  pausedAt = now;
}

/** 页面回前台/显示：把上一段暂停时长计入扣除基线 */
export function resumeStudySessionRecording(now: number = Date.now()): void {
  if (pausedAt === null) {
    return;
  }
  pausedMsAccum += Math.max(0, now - pausedAt);
  pausedAt = null;
}

export function peekStudyAttemptMeta(wordId: string): {
  attemptsBefore: number;
  firstOutcomeBefore?: StudyFirstOutcome;
} {
  const row = agg.get(wordId) ?? { attempts: 0 };
  return {
    attemptsBefore: row.attempts,
    firstOutcomeBefore: row.firstOutcome,
  };
}

export function recordStudyAttempt(wordId: string, isCorrect: boolean): void {
  const row = agg.get(wordId) ?? { attempts: 0 };
  if (row.firstOutcome === undefined) {
    row.firstOutcome = isCorrect ? "correct" : "incorrect";
  }
  row.attempts += 1;
  agg.set(wordId, row);
}

export function undoStudyAttempt(
  wordId: string,
  meta: {
    attemptsBefore: number;
    firstOutcomeBefore?: StudyFirstOutcome;
    touchedFirstOutcome: boolean;
  }
): void {
  const row = agg.get(wordId);
  if (!row) {
    return;
  }
  row.attempts = meta.attemptsBefore;
  if (meta.touchedFirstOutcome) {
    if (meta.firstOutcomeBefore === undefined) {
      delete row.firstOutcome;
    } else {
      row.firstOutcome = meta.firstOutcomeBefore;
    }
  }
  agg.set(wordId, row);
}

export function resetStudySessionRecording(): void {
  startedAt = null;
  groupWordIds = [];
  agg.clear();
  pausedMsAccum = 0;
  pausedAt = null;
}

export function finalizeStudySession(
  now: number = Date.now()
): VocabStudySession | null {
  if (startedAt === null || groupWordIds.length === 0) {
    return null;
  }
  const completedAt = now;
  // 结算瞬间仍处于暂停态（如后台完成）时，把未结算的暂停段也扣除
  const trailingPause =
    pausedAt !== null ? Math.max(0, completedAt - pausedAt) : 0;
  const activeDuration = Math.max(
    0,
    completedAt - startedAt - pausedMsAccum - trailingPause
  );
  const items: StudySessionItem[] = groupWordIds.map((word_id) => {
    const a = agg.get(word_id);
    return {
      word_id,
      first_outcome: a?.firstOutcome ?? "incorrect",
      attempt_count: a?.attempts ?? 0,
    };
  });
  const correct_count = items.filter((i) => i.first_outcome === "correct").length;
  const session: VocabStudySession = {
    id: randomSessionId(completedAt),
    started_at: startedAt,
    completed_at: completedAt,
    duration_ms: activeDuration,
    total_count: groupWordIds.length,
    correct_count,
    items,
  };
  resetStudySessionRecording();
  return session;
}

export function exportStudyRecorderState(): {
  startedAt: number;
  groupWordIds: string[];
  agg: SerializedStudyAgg[];
  pausedMsAccum?: number;
} | null {
  if (startedAt === null) {
    return null;
  }
  const rows: SerializedStudyAgg[] = [];
  for (const wordId of groupWordIds) {
    const row = agg.get(wordId);
    rows.push({
      wordId,
      attempts: row?.attempts ?? 0,
      firstOutcome: row?.firstOutcome,
    });
  }
  return {
    startedAt,
    groupWordIds: [...groupWordIds],
    agg: rows,
    pausedMsAccum,
  };
}

export interface SerializedStudyAgg {
  wordId: string;
  attempts: number;
  firstOutcome?: StudyFirstOutcome;
}

export function restoreStudyRecorderState(snapshot: {
  startedAt: number;
  groupWordIds: string[];
  agg: SerializedStudyAgg[];
  pausedMsAccum?: number;
}): void {
  startedAt = snapshot.startedAt;
  groupWordIds = [...snapshot.groupWordIds];
  agg.clear();
  // 跨检查点恢复后从前台重新计时：不恢复暂停句柄，仅继承已累计的扣除量
  pausedMsAccum = snapshot.pausedMsAccum ?? 0;
  pausedAt = null;
  for (const row of snapshot.agg) {
    agg.set(row.wordId, {
      attempts: row.attempts,
      firstOutcome: row.firstOutcome,
    });
  }
}
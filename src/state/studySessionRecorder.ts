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

export function beginStudySessionRecording(wordIds: readonly string[]): void {
  startedAt = Date.now();
  groupWordIds = [...wordIds];
  agg.clear();
  for (const id of wordIds) {
    agg.set(id, { attempts: 0 });
  }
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
}

export function finalizeStudySession(): VocabStudySession | null {
  if (startedAt === null || groupWordIds.length === 0) {
    return null;
  }
  const completedAt = Date.now();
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
    duration_ms: Math.max(0, completedAt - startedAt),
    total_count: groupWordIds.length,
    correct_count,
    items,
  };
  resetStudySessionRecording();
  return session;
}
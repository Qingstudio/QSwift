import type { StorageIO } from "@/core/storage";
import type { VocabStudySession } from "@/core/studySessionTypes";

export const VOCAB_STUDY_SESSIONS_KEY = "vocab_study_sessions";

let lastCommittedSession: VocabStudySession | null = null;

function parseSessions(raw: string | null): VocabStudySession[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return data.filter(isVocabStudySession);
  } catch {
    return [];
  }
}

function isVocabStudySession(value: unknown): value is VocabStudySession {
  if (!value || typeof value !== "object") return false;
  const s = value as VocabStudySession;
  return (
    typeof s.id === "string" &&
    typeof s.started_at === "number" &&
    typeof s.completed_at === "number" &&
    typeof s.duration_ms === "number" &&
    typeof s.total_count === "number" &&
    typeof s.correct_count === "number" &&
    Array.isArray(s.items)
  );
}

export function loadStudySessions(io: StorageIO): VocabStudySession[] {
  return parseSessions(io.get(VOCAB_STUDY_SESSIONS_KEY));
}

export function appendStudySession(io: StorageIO, session: VocabStudySession): void {
  const list = loadStudySessions(io);
  list.push(session);
  io.set(VOCAB_STUDY_SESSIONS_KEY, JSON.stringify(list));
  lastCommittedSession = session;
}

export function getLastStudySession(): VocabStudySession | null {
  return lastCommittedSession;
}

export function clearLastStudySessionForTests(): void {
  lastCommittedSession = null;
}
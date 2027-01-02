import type { StorageIO } from "@/core/storage";
import type { VocabStudySession } from "@/core/studySessionTypes";

export const VOCAB_STUDY_SESSIONS_KEY = "vocab_study_sessions";

/** 流水上限：超出后仅保留最近的记录，避免长期使用后全量 JSON 无限膨胀 */
const MAX_STUDY_SESSIONS = 500;
/** 流水保留天数：更早的会话在追加时滚动清理（连续天数统计不受影响） */
const MAX_SESSION_AGE_DAYS = 180;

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
  const cutoff = Date.now() - MAX_SESSION_AGE_DAYS * 24 * 60 * 60 * 1000;
  const list = loadStudySessions(io)
    .filter((s) => s.completed_at >= cutoff)
    .concat(session)
    .slice(-MAX_STUDY_SESSIONS);
  io.set(VOCAB_STUDY_SESSIONS_KEY, JSON.stringify(list));
  lastCommittedSession = session;
}

export function getLastStudySession(): VocabStudySession | null {
  return lastCommittedSession;
}

export function clearLastStudySessionForTests(): void {
  lastCommittedSession = null;
}

function isSameLocalDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

/**
 * 今日已学词数（按本地日历日）。
 * 同一天可能包含父轮、首错专练子轮和末词补测轮（词集合重叠），
 * 因此优先按 word_id 去重；缺少 items 的旧/异常记录回退为 total_count 求和。
 */
/** 今日已学词数（按本地日历日），纯函数变体：调用方自己加载会话列表，避免重复解析 */
export function todayLearnedCountFrom(
  sessions: VocabStudySession[],
  now: number
): number {
  const todaySessions = sessions.filter((s) =>
    isSameLocalDay(s.completed_at, now)
  );
  const wordIds = new Set<string>();
  let fallbackCount = 0;
  let hasItems = false;
  for (const s of todaySessions) {
    if (Array.isArray(s.items) && s.items.length > 0) {
      hasItems = true;
      for (const item of s.items) {
        if (item?.word_id) wordIds.add(item.word_id);
      }
    } else {
      fallbackCount += s.total_count;
    }
  }
  if (!hasItems) {
    return todaySessions.reduce((sum, s) => sum + s.total_count, 0);
  }
  return wordIds.size + fallbackCount;
}

export function todayLearnedCount(io: StorageIO, now: number): number {
  return todayLearnedCountFrom(loadStudySessions(io), now);
}

/** 连续学习天数（从今天/昨天往前数，每天至少完成 1 个 session），纯函数变体 */
export function studyStreakDaysFrom(
  sessions: VocabStudySession[],
  now: number
): number {
  const list = sessions;
  if (list.length === 0) return 0;
  const daySet = new Set<string>();
  for (const s of list) {
    const d = new Date(s.completed_at);
    daySet.add(
      `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    );
  }
  let streak = 0;
  const cursor = new Date(now);
  // 如果今天没学过，从昨天开始数
  const todayKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
  if (!daySet.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (true) {
    const key = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    if (daySet.has(key)) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function studyStreakDays(io: StorageIO, now: number): number {
  return studyStreakDaysFrom(loadStudySessions(io), now);
}
import type { StudyFirstOutcome, VocabStudySession } from "@/core/studySessionTypes";
import type { WordItem } from "@/core/types";
import {
  formatFirstCorrectRate,
  formatStudyDurationMs,
} from "@/utils/studySessionDisplay";

/** 历史列表行：会话 + 展示文案（时间 / 统计摘要） */
export interface StudySessionListItem {
  session: VocabStudySession;
  timeLabel: string;
  statLabel: string;
}

/** 首次作答明细行：词文尽量从词库解析，解析不到回退 word_id（lemma 词包即单词本身） */
export interface StudySessionDetailRow {
  wordId: string;
  wordText: string;
  meaning: string | null;
  firstOutcome: StudyFirstOutcome;
  attemptCount: number;
}

/** 按完成时间倒序（新的在前） */
export function sortSessionsByCompletedDesc(
  sessions: VocabStudySession[]
): VocabStudySession[] {
  return [...sessions].sort((a, b) => b.completed_at - a.completed_at);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function sameLocalDate(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** 时间标签：今天/昨天带时刻，同年 M月D日，跨年带年份 */
export function formatSessionTimeLabel(completedAt: number, now: number): string {
  const d = new Date(completedAt);
  const n = new Date(now);
  const hhmm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  if (sameLocalDate(d, n)) {
    return `今天 ${hhmm}`;
  }
  const yesterday = new Date(now - 24 * 60 * 60 * 1000);
  if (sameLocalDate(d, yesterday)) {
    return `昨天 ${hhmm}`;
  }
  if (d.getFullYear() === n.getFullYear()) {
    return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm}`;
  }
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 统计摘要：N 词 · 首对 P% · 用时 */
export function sessionStatLabel(session: VocabStudySession): string {
  return `${session.total_count} 词 · 首对 ${formatFirstCorrectRate(
    session.correct_count,
    session.total_count
  )} · ${formatStudyDurationMs(session.duration_ms)}`;
}

export function buildSessionListItem(
  session: VocabStudySession,
  now: number
): StudySessionListItem {
  return {
    session,
    timeLabel: formatSessionTimeLabel(session.completed_at, now),
    statLabel: sessionStatLabel(session),
  };
}

export function buildSessionDetailRows(
  session: VocabStudySession,
  wordsById: Map<string, WordItem>
): StudySessionDetailRow[] {
  return session.items.map((item) => {
    const word = wordsById.get(item.word_id);
    return {
      wordId: item.word_id,
      wordText: word?.word ?? item.word_id,
      meaning: word?.meaning ?? null,
      firstOutcome: item.first_outcome,
      attemptCount: item.attempt_count,
    };
  });
}

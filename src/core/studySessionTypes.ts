export type StudyFirstOutcome = "correct" | "incorrect";

export interface StudySessionItem {
  word_id: string;
  first_outcome: StudyFirstOutcome;
  attempt_count: number;
}

/** 单次完成一组单词的行为快照（独立键 `vocab_study_sessions`） */
export interface VocabStudySession {
  id: string;
  started_at: number;
  completed_at: number;
  duration_ms: number;
  total_count: number;
  correct_count: number;
  items: StudySessionItem[];
}
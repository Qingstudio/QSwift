import type { QuizMode, QuizQuestion } from "@/core/phonicsQuiz";
import type { AccentType } from "@/data/phonicsData";

/** 音标通关测验中断进度的独立存储键（游离于主 StorageRoot 之外，仅本测验使用） */
export const PHONICS_QUIZ_CHECKPOINT_KEY = "vocab_phonics_quiz_checkpoint";
export const PHONICS_QUIZ_CHECKPOINT_VERSION = 1;

export interface PhonicsQuizCheckpoint {
  version: typeof PHONICS_QUIZ_CHECKPOINT_VERSION;
  savedAt: number;
  accent: AccentType;
  mode: QuizMode;
  groupId: string;
  queue: QuizQuestion[];
  currentIndex: number;
  answered: boolean;
  lastCorrect: boolean;
  selectedId: string | null;
  completed: boolean;
}

export interface PhonicsQuizStateSnapshot {
  mode: QuizMode;
  groupId: string;
  queue: QuizQuestion[];
  currentIndex: number;
  answered: boolean;
  lastCorrect: boolean;
  selectedId: string | null;
  completed: boolean;
}

function isAccent(value: unknown): value is AccentType {
  return value === "us" || value === "uk";
}

function isQuizMode(value: unknown): value is QuizMode {
  return value === "group" || value === "all";
}

/** 序列化测验状态；空队列/已完成态不产生检查点（返回 null，调用方应清除旧键） */
export function serializePhonicsQuizCheckpoint(
  accent: AccentType,
  state: PhonicsQuizStateSnapshot,
  now: number = Date.now()
): PhonicsQuizCheckpoint | null {
  if (state.completed || state.queue.length === 0) {
    return null;
  }
  return {
    version: PHONICS_QUIZ_CHECKPOINT_VERSION,
    savedAt: now,
    accent,
    mode: state.mode,
    groupId: state.groupId,
    queue: state.queue,
    currentIndex: state.currentIndex,
    answered: state.answered,
    lastCorrect: state.lastCorrect,
    selectedId: state.selectedId,
    completed: false,
  };
}

/** 校验并解析检查点；口音不一致（美/英数据不同）或结构损坏时返回 null */
export function parsePhonicsQuizCheckpoint(
  raw: string | null,
  expectedAccent: AccentType
): PhonicsQuizCheckpoint | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const cp = data as Partial<PhonicsQuizCheckpoint>;
  if (cp.version !== PHONICS_QUIZ_CHECKPOINT_VERSION) return null;
  if (!isAccent(cp.accent) || cp.accent !== expectedAccent) return null;
  if (!isQuizMode(cp.mode)) return null;
  if (typeof cp.groupId !== "string" || !cp.groupId) return null;
  if (!Array.isArray(cp.queue) || cp.queue.length === 0) return null;
  if (
    typeof cp.currentIndex !== "number" ||
    !Number.isInteger(cp.currentIndex) ||
    cp.currentIndex < 0 ||
    cp.currentIndex >= cp.queue.length
  ) {
    return null;
  }
  if (typeof cp.answered !== "boolean") return null;
  if (typeof cp.lastCorrect !== "boolean") return null;
  if (cp.selectedId !== null && typeof cp.selectedId !== "string") return null;
  // 已作答态必须有选中项，否则反馈 UI 无法还原
  if (cp.answered && !cp.selectedId) return null;
  return cp as PhonicsQuizCheckpoint;
}

/** 同步存储读取（uni.storage；node/异常环境安全降级为 null） */
export function readPhonicsQuizCheckpoint(
  expectedAccent: AccentType
): PhonicsQuizCheckpoint | null {
  try {
    if (typeof uni === "undefined" || typeof uni.getStorageSync !== "function") {
      return null;
    }
    const raw = uni.getStorageSync(PHONICS_QUIZ_CHECKPOINT_KEY) as unknown;
    const text = typeof raw === "string" ? raw : raw ? JSON.stringify(raw) : null;
    return parsePhonicsQuizCheckpoint(text, expectedAccent);
  } catch {
    return null;
  }
}

export function writePhonicsQuizCheckpoint(checkpoint: PhonicsQuizCheckpoint): void {
  try {
    if (typeof uni === "undefined" || typeof uni.setStorageSync !== "function") {
      return;
    }
    uni.setStorageSync(PHONICS_QUIZ_CHECKPOINT_KEY, JSON.stringify(checkpoint));
  } catch {
    /* 存储满/不可用时静默：测验本身不依赖持久化 */
  }
}

export function clearPhonicsQuizCheckpoint(): void {
  try {
    if (typeof uni === "undefined" || typeof uni.removeStorageSync !== "function") {
      return;
    }
    uni.removeStorageSync(PHONICS_QUIZ_CHECKPOINT_KEY);
  } catch {
    /* ignore */
  }
}

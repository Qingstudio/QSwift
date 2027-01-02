import {
  DEFAULT_DECK_ID,
  isAllowedDeckId,
  SCHEMA_VERSION,
  STORAGE_KEY,
} from "./constants";
import type { StorageRoot, WordItem, WordProgress } from "./types";
import { upsertProgress } from "./progress";

/** 规范化词目：跨词包共享进度的全局索引键（大小写/空白无关） */
export function normalizeLemma(word: string): string {
  return word.trim().toLowerCase().replace(/\s+/g, " ");
}

/** 词条 -> 全局进度键；优先 lemma，其次 word */
export function progressKeyForWord(word: Pick<WordItem, "word" | "lemma">): string {
  return normalizeLemma(word.lemma || word.word);
}

/** 按规范化词目读取进度（兼容旧词包 ID 尚未迁移时按 word 丢失的场景） */
export function findProgressByLemma(
  progress: WordProgress[],
  lemma: string
): WordProgress | null {
  const key = normalizeLemma(lemma);
  return progress.find((p) => p.wordId === key) ?? null;
}

/** 词条对应的进度（CET 四包 wordId 即规范化词目，跨包天然继承） */
export function findProgressForWord(
  progress: WordProgress[],
  word: Pick<WordItem, "word" | "lemma">
): WordProgress | null {
  const key = progressKeyForWord(word);
  return findProgressByLemma(progress, key);
}

function masteryRank(p: WordProgress): number {
  // Pool 1 (mastered) > Pool 2 > Pool 3; within a pool more validHits wins.
  return (4 - p.pool) * 100 + p.validHits * 10 + (p.isStarred ? 2 : 0) + (p.isMasteredManual ? 1 : 0);
}

/**
 * 将旧版词包 ID（c4_0001 / c6_0001 / c6f_0001 …）迁移为规范化词目键。
 * 同一词目多条记录时保留掌握度更高者，并合并星标/复习次数等字段。
 */
export function migrateProgressToLemmaKeys(
  root: StorageRoot,
  idToLemma: Record<string, string>
): { root: StorageRoot; changed: boolean } {
  let changed = false;
  const merged = new Map<string, WordProgress>();
  for (const entry of root.progress) {
    const mapped = idToLemma[entry.wordId];
    const nextId = mapped ? normalizeLemma(mapped) : entry.wordId;
    if (nextId !== entry.wordId) changed = true;
    const candidate: WordProgress = nextId === entry.wordId ? entry : { ...entry, wordId: nextId };
    const prev = merged.get(nextId);
    if (!prev) {
      merged.set(nextId, candidate);
      continue;
    }
    changed = true;
    const primary = masteryRank(candidate) > masteryRank(prev) ? candidate : prev;
    const secondary = primary === candidate ? prev : candidate;
    merged.set(nextId, {
      ...primary,
      lastValidHitAt: Math.max(prev.lastValidHitAt, candidate.lastValidHitAt),
      isStarred: prev.isStarred || candidate.isStarred,
      isMasteredManual: prev.isMasteredManual || candidate.isMasteredManual,
      reviewCount: Math.max(prev.reviewCount, candidate.reviewCount),
      updatedAt: Math.max(prev.updatedAt, candidate.updatedAt),
      deviceId: primary.deviceId || secondary.deviceId,
    });
  }
  if (!changed) {
    return { root, changed: false };
  }
  return {
    root: { ...root, progress: [...merged.values()] },
    changed: true,
  };
}

export interface StorageIO {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export function createDefaultStorageRoot(deviceId: string, now: number): StorageRoot {
  return {
    schemaVersion: SCHEMA_VERSION,
    progressUpdatedAt: now,
    settingsUpdatedAt: now,
    deviceId,
    progress: [],
    settings: {
      deckId: DEFAULT_DECK_ID,
      groupSize: 20,
      pauseMs: 1500,
      playRepeat: 2,
      showIpa: true,
      showMeaning: true,
      phoneticsPassed: false,
      phoneticSystem: "us",
      randomAccent: false,
      audioMode: "unified",
      audioBaseUrl: "",
      speechRate: 0.85,
      doubleRead: true,
      readGapMs: 900,
      autoNextOnCorrectMs: 1500,
      quizOptionLayout: "list",
      phoneticsAutoNextOnCorrectMs: 1500,
      phoneticsAutoReadExamplesOnCorrect: true,
      phoneticsAutoReplayPromptOnWrong: false,
    },
  };
}

export function assertStorageRoot(value: unknown): StorageRoot {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid storage root");
  }
  const root = value as StorageRoot;
  if (root.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(`Unsupported schemaVersion: ${root.schemaVersion}`);
  }
  if (typeof root.progressUpdatedAt !== "number") {
    throw new Error("Missing progressUpdatedAt");
  }
  if (typeof root.settingsUpdatedAt !== "number") {
    throw new Error("Missing settingsUpdatedAt");
  }
  if (typeof root.deviceId !== "string" || !root.deviceId) {
    throw new Error("Missing deviceId");
  }
  if (!Array.isArray(root.progress)) {
    throw new Error("progress must be an array");
  }
  if (!root.settings || typeof root.settings !== "object") {
    throw new Error("Missing settings");
  }
  const { settings } = root;
  if (!isAllowedDeckId(settings.deckId)) {
    throw new Error(`Invalid deckId: ${settings.deckId}`);
  }
  if (
    !Number.isInteger(settings.groupSize) ||
    settings.groupSize < 5 ||
    settings.groupSize > 100
  ) {
    throw new Error("Invalid groupSize");
  }
  return root;
}

export function loadStorageRoot(io: StorageIO): StorageRoot | null {
  const raw = io.get(STORAGE_KEY);
  if (raw == null) {
    return null;
  }
  return assertStorageRoot(JSON.parse(raw));
}

export function saveStorageRoot(io: StorageIO, root: StorageRoot): void {
  assertStorageRoot(root);
  io.set(STORAGE_KEY, JSON.stringify(root));
}

export function applyProgressChange(
  root: StorageRoot,
  wordId: string,
  mutate: (current: WordProgress | null) => WordProgress,
  now: number
): StorageRoot {
  const existing = root.progress.find((p) => p.wordId === wordId) ?? null;
  const next = mutate(existing);
  const { progress, progressUpdatedAt } = upsertProgress(
    root.progress,
    next,
    now
  );
  return { ...root, progress, progressUpdatedAt };
}
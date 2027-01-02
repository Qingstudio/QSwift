import { isAllowedDeckId, SCHEMA_VERSION } from "./constants";
import { LONG_REVIEW_STAGE_DAYS } from "./longReview";
import { countMastered } from "./progress";
import type { PoolId, StorageRoot, WordProgress } from "./types";

/** 长期复习合法阶段（与引擎间隔表同源：下标 0 占位，阶段 1..N） */
const LONG_REVIEW_STAGES = new Set<number>(
  LONG_REVIEW_STAGE_DAYS.map((_, i) => i).filter((i) => i >= 1)
);

export interface ImportPreview {
  deckId: string;
  progressUpdatedAt: number;
  settingsUpdatedAt: number;
  progressRecordCount: number;
  masteredCount: number;
  localProgressRecordCount: number;
  localMasteredCount: number;
}

function isPoolId(n: unknown): n is PoolId {
  return n === 1 || n === 2 || n === 3;
}

function isValidHits(n: unknown): n is 0 | 1 | 2 {
  return n === 0 || n === 1 || n === 2;
}

function progressComboOk(pool: PoolId, validHits: 0 | 1 | 2): boolean {
  if (pool === 3) return validHits === 0;
  if (pool === 2) return validHits === 1;
  return validHits === 2;
}

export function validateProgressEntry(
  raw: unknown,
  index: number
): WordProgress | string {
  if (!raw || typeof raw !== "object") {
    return `progress[${index}]: entry must be an object`;
  }
  const e = raw as Record<string, unknown>;
  if (typeof e.wordId !== "string" || !e.wordId.trim()) {
    return `progress[${index}]: wordId must be a non-empty string`;
  }
  if (!isPoolId(e.pool)) {
    return `progress[${index}].${e.wordId}: invalid pool`;
  }
  if (!isValidHits(e.validHits)) {
    return `progress[${index}].${e.wordId}: validHits must be 0, 1, or 2`;
  }
  if (!progressComboOk(e.pool, e.validHits)) {
    return `progress[${index}].${e.wordId}: pool ${e.pool} incompatible with validHits ${e.validHits}`;
  }
  if (typeof e.isStarred !== "boolean" || typeof e.isMasteredManual !== "boolean") {
    return `progress[${index}].${e.wordId}: isStarred and isMasteredManual must be boolean`;
  }
  if (
    typeof e.lastValidHitAt !== "number" ||
    !Number.isFinite(e.lastValidHitAt) ||
    e.lastValidHitAt < 0
  ) {
    return `progress[${index}].${e.wordId}: lastValidHitAt must be a non-negative finite number`;
  }
  if (
    typeof e.updatedAt !== "number" ||
    !Number.isFinite(e.updatedAt) ||
    e.updatedAt < 0
  ) {
    return `progress[${index}].${e.wordId}: updatedAt must be a non-negative finite number`;
  }
  if (!Number.isInteger(e.reviewCount) || (e.reviewCount as number) < 0) {
    return `progress[${index}].${e.wordId}: reviewCount must be a non-negative integer`;
  }
  if (typeof e.deviceId !== "string" || !e.deviceId) {
    return `progress[${index}].${e.wordId}: deviceId must be a non-empty string`;
  }
  let lastPracticedAt: number | undefined;
  if (e.lastPracticedAt !== undefined && e.lastPracticedAt !== null) {
    if (
      typeof e.lastPracticedAt !== "number" ||
      !Number.isFinite(e.lastPracticedAt) ||
      e.lastPracticedAt < 0
    ) {
      return `progress[${index}].${e.wordId}: invalid lastPracticedAt`;
    }
    lastPracticedAt = e.lastPracticedAt;
  }
  let longReviewStage: WordProgress["longReviewStage"];
  if (e.longReviewStage !== undefined && e.longReviewStage !== null) {
    if (
      typeof e.longReviewStage !== "number" ||
      !LONG_REVIEW_STAGES.has(e.longReviewStage)
    ) {
      return `progress[${index}].${e.wordId}: invalid longReviewStage`;
    }
    longReviewStage = e.longReviewStage as WordProgress["longReviewStage"];
  }
  let longReviewDueAt: number | undefined;
  if (e.longReviewDueAt !== undefined && e.longReviewDueAt !== null) {
    if (
      typeof e.longReviewDueAt !== "number" ||
      !Number.isFinite(e.longReviewDueAt) ||
      e.longReviewDueAt < 0
    ) {
      return `progress[${index}].${e.wordId}: invalid longReviewDueAt`;
    }
    longReviewDueAt = e.longReviewDueAt;
  }
  let softCorrectCount: number | undefined;
  if (e.softCorrectCount !== undefined && e.softCorrectCount !== null) {
    if (
      typeof e.softCorrectCount !== "number" ||
      !Number.isInteger(e.softCorrectCount) ||
      (e.softCorrectCount as number) < 0
    ) {
      return `progress[${index}].${e.wordId}: invalid softCorrectCount`;
    }
    softCorrectCount = e.softCorrectCount as number;
  }
  return {
    wordId: e.wordId.trim(),
    pool: e.pool,
    validHits: e.validHits,
    isStarred: e.isStarred,
    isMasteredManual: e.isMasteredManual,
    lastValidHitAt: e.lastValidHitAt,
    lastPracticedAt,
    reviewCount: e.reviewCount as number,
    updatedAt: e.updatedAt,
    deviceId: e.deviceId,
    longReviewStage,
    longReviewDueAt,
    softCorrectCount,
  };
}

const PAUSE_MS = new Set([500, 1000, 1500, 2000, 2200, 3000]);
const PLAY_REPEAT = new Set([1, 2, 3]);
const AUTO_NEXT = new Set([0, 1000, 1500, 2000, 3000]);
const PHONETICS_AUTO = new Set([0, 1000, 1500, 2000, 3000, -1]);
const SPEECH_RATES = new Set([0.75, 0.85, 0.95, 1]);
const READ_GAPS = new Set([600, 900, 1200]);

function validateSettings(raw: unknown): StorageRoot["settings"] | string {
  if (!raw || typeof raw !== "object") {
    return "settings must be an object";
  }
  const s = raw as Record<string, unknown>;
  if (typeof s.deckId !== "string" || !isAllowedDeckId(s.deckId)) {
    return `Invalid deckId: ${String(s.deckId)}`;
  }
  if (
    !Number.isInteger(s.groupSize) ||
    (s.groupSize as number) < 5 ||
    (s.groupSize as number) > 100
  ) {
    return "Invalid groupSize";
  }
  if (!PAUSE_MS.has(s.pauseMs as number)) {
    return "Invalid pauseMs";
  }
  if (!PLAY_REPEAT.has(s.playRepeat as number)) {
    return "Invalid playRepeat";
  }
  if (typeof s.showIpa !== "boolean" || typeof s.showMeaning !== "boolean") {
    return "showIpa and showMeaning must be boolean";
  }
  if (typeof s.phoneticsPassed !== "boolean") {
    return "phoneticsPassed must be boolean";
  }
  if (s.phoneticSystem !== "us" && s.phoneticSystem !== "uk") {
    return "Invalid phoneticSystem";
  }
  if (typeof s.randomAccent !== "boolean") {
    return "randomAccent must be boolean";
  }
  const audioMode = s.audioMode ?? "unified";
  if (audioMode !== "unified" && audioMode !== "human_first") {
    return "Invalid audioMode";
  }
  if (typeof s.audioBaseUrl !== "string" && s.audioBaseUrl !== undefined) {
    return "audioBaseUrl must be a string";
  }
  const autoNext = s.autoNextOnCorrectMs ?? 1500;
  if (!AUTO_NEXT.has(autoNext as number)) {
    return "Invalid autoNextOnCorrectMs";
  }
  const layout = s.quizOptionLayout ?? "list";
  if (layout !== "list" && layout !== "grid") {
    return "Invalid quizOptionLayout";
  }
  const phAuto = s.phoneticsAutoNextOnCorrectMs ?? 1500;
  if (!PHONETICS_AUTO.has(phAuto as number)) {
    return "Invalid phoneticsAutoNextOnCorrectMs";
  }
  if (
    typeof s.phoneticsAutoReadExamplesOnCorrect !== "boolean" &&
    s.phoneticsAutoReadExamplesOnCorrect !== undefined
  ) {
    return "Invalid phoneticsAutoReadExamplesOnCorrect";
  }
  if (
    typeof s.phoneticsAutoReplayPromptOnWrong !== "boolean" &&
    s.phoneticsAutoReplayPromptOnWrong !== undefined
  ) {
    return "Invalid phoneticsAutoReplayPromptOnWrong";
  }
  if (typeof s.blindListen === "boolean" || s.blindListen === undefined) {
    /* ok */
  } else {
    return "Invalid blindListen";
  }
  if (typeof s.recallBeforeOptions === "boolean" || s.recallBeforeOptions === undefined) {
    /* ok */
  } else {
    return "Invalid recallBeforeOptions";
  }
  // 可选朗读偏好：非法/缺省回落 undefined（消费侧有默认值），合法值必须随备份恢复
  let speechRate: StorageRoot["settings"]["speechRate"];
  if (s.speechRate !== undefined) {
    if (typeof s.speechRate !== "number" || !SPEECH_RATES.has(s.speechRate)) {
      return "Invalid speechRate";
    }
    speechRate = s.speechRate as StorageRoot["settings"]["speechRate"];
  }
  let doubleRead: boolean | undefined;
  if (s.doubleRead !== undefined) {
    if (typeof s.doubleRead !== "boolean") {
      return "Invalid doubleRead";
    }
    doubleRead = s.doubleRead;
  }
  let readGapMs: StorageRoot["settings"]["readGapMs"];
  if (s.readGapMs !== undefined) {
    if (typeof s.readGapMs !== "number" || !READ_GAPS.has(s.readGapMs)) {
      return "Invalid readGapMs";
    }
    readGapMs = s.readGapMs as StorageRoot["settings"]["readGapMs"];
  }
  return {
    deckId: s.deckId,
    groupSize: s.groupSize as number,
    pauseMs: s.pauseMs as StorageRoot["settings"]["pauseMs"],
    playRepeat: s.playRepeat as 1 | 2 | 3,
    showIpa: s.showIpa,
    showMeaning: s.showMeaning,
    phoneticsPassed: s.phoneticsPassed,
    phoneticSystem: s.phoneticSystem,
    randomAccent: s.randomAccent,
    audioMode,
    audioBaseUrl: typeof s.audioBaseUrl === "string" ? s.audioBaseUrl : "",
    autoNextOnCorrectMs: autoNext as StorageRoot["settings"]["autoNextOnCorrectMs"],
    quizOptionLayout: layout,
    phoneticsAutoNextOnCorrectMs: phAuto as StorageRoot["settings"]["phoneticsAutoNextOnCorrectMs"],
    phoneticsAutoReadExamplesOnCorrect:
      s.phoneticsAutoReadExamplesOnCorrect !== false,
    phoneticsAutoReplayPromptOnWrong: s.phoneticsAutoReplayPromptOnWrong === true,
    blindListen: s.blindListen === true ? true : undefined,
    recallBeforeOptions: s.recallBeforeOptions === true ? true : undefined,
    phoneticsStudiedAck: s.phoneticsStudiedAck === true ? true : undefined,
    // 默认开启：undefined 视为开，仅显式 false 关闭
    longReviewExperiment: s.longReviewExperiment === false ? false : undefined,
    speechRate,
    doubleRead,
    readGapMs,
  };
}

export function parseImportJson(
  raw: string
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (!raw.trim()) {
    return { ok: false, error: "Empty file" };
  }
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false, error: "Invalid JSON" };
  }
}

export function normalizeImportedRoot(
  value: unknown,
  opts: {
    localDeviceId: string;
    localSettings?: StorageRoot["settings"];
    localSettingsUpdatedAt?: number;
  }
): { ok: true; root: StorageRoot } | { ok: false; error: string } {
  if (!value || typeof value !== "object") {
    return { ok: false, error: "Invalid storage root" };
  }
  const v = value as Record<string, unknown>;
  const version = v.schemaVersion;
  if (version !== SCHEMA_VERSION) {
    return {
      ok: false,
      error:
        version == null
          ? "Missing schemaVersion"
          : `Unsupported schemaVersion: ${String(version)}`,
    };
  }
  if (
    typeof v.progressUpdatedAt !== "number" ||
    !Number.isFinite(v.progressUpdatedAt) ||
    v.progressUpdatedAt < 0
  ) {
    return { ok: false, error: "Missing or invalid progressUpdatedAt" };
  }
  if (
    typeof v.settingsUpdatedAt !== "number" ||
    !Number.isFinite(v.settingsUpdatedAt) ||
    v.settingsUpdatedAt < 0
  ) {
    return { ok: false, error: "Missing or invalid settingsUpdatedAt" };
  }
  if (typeof v.deviceId !== "string" || !v.deviceId) {
    return { ok: false, error: "Missing deviceId" };
  }
  if (!Array.isArray(v.progress)) {
    return { ok: false, error: "progress must be an array" };
  }

  const progress: WordProgress[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < v.progress.length; i++) {
    const entry = validateProgressEntry(v.progress[i], i);
    if (typeof entry === "string") {
      return { ok: false, error: entry };
    }
    if (seen.has(entry.wordId)) {
      return {
        ok: false,
        error: `Duplicate progress wordId: ${entry.wordId}`,
      };
    }
    seen.add(entry.wordId);
    progress.push(entry);
  }

  const settings = validateSettings(v.settings);
  if (typeof settings === "string") {
    return { ok: false, error: settings };
  }

  const keepLocalSettings =
    opts.localSettings != null &&
    opts.localSettingsUpdatedAt != null &&
    opts.localSettingsUpdatedAt > v.settingsUpdatedAt;

  const root: StorageRoot = {
    schemaVersion: SCHEMA_VERSION,
    progressUpdatedAt: v.progressUpdatedAt,
    settingsUpdatedAt: keepLocalSettings
      ? opts.localSettingsUpdatedAt!
      : v.settingsUpdatedAt,
    deviceId: opts.localDeviceId,
    progress,
    settings: keepLocalSettings ? opts.localSettings! : settings,
  };

  return { ok: true, root };
}

export function buildImportPreview(
  incoming: StorageRoot,
  current: StorageRoot
): ImportPreview {
  return {
    deckId: incoming.settings.deckId,
    progressUpdatedAt: incoming.progressUpdatedAt,
    settingsUpdatedAt: incoming.settingsUpdatedAt,
    progressRecordCount: incoming.progress.length,
    masteredCount: countMastered(incoming.progress),
    localProgressRecordCount: current.progress.length,
    localMasteredCount: countMastered(current.progress),
  };
}

export function formatImportPreviewLine(p: ImportPreview): string {
  const t = new Date(p.progressUpdatedAt).toLocaleString();
  return `来源备份 · ${t}\n进度 ${p.localProgressRecordCount}→${p.progressRecordCount} 条 · 掌握 ${p.localMasteredCount}→${p.masteredCount}\n词书 ${p.deckId}`;
}
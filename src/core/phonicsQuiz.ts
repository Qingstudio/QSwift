import { PHONEMES_48, ipaFor, type AccentType, type PhonemeItem } from "@/data/phonicsData";

const PHONEME_MAP = new Map<string, PhonemeItem>(
  PHONEMES_48.map((item) => [item.id, item])
);

function shuffle<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export type QuizMode = "group" | "all";

export interface QuizQuestion {
  target: PhonemeItem;
  options: PhonemeItem[];
  isRetry?: boolean;
}

function optionDisplayKey(item: PhonemeItem, accent: AccentType): string {
  return ipaFor(item, accent);
}

/** 干扰项在界面上按 IPA 展示，须在同一口音下互不相同 */
function pickUniqueDistractors(
  target: PhonemeItem,
  accent: AccentType,
  needCount: number
): PhonemeItem[] {
  const usedIds = new Set<string>([target.id]);
  const usedLabels = new Set<string>([optionDisplayKey(target, accent)]);
  const chosen: PhonemeItem[] = [];

  const tryAdd = (item: PhonemeItem | undefined) => {
    if (!item || usedIds.has(item.id)) return;
    const label = optionDisplayKey(item, accent);
    if (usedLabels.has(label)) return;
    usedIds.add(item.id);
    usedLabels.add(label);
    chosen.push(item);
  };

  for (const id of target.distractors) {
    if (chosen.length >= needCount) break;
    tryAdd(PHONEME_MAP.get(id));
  }

  const backfillPools = [
    shuffle(PHONEMES_48.filter((p) => p.groupId === target.groupId)),
    shuffle(PHONEMES_48),
  ];
  for (const pool of backfillPools) {
    if (chosen.length >= needCount) break;
    for (const item of pool) {
      if (chosen.length >= needCount) break;
      tryAdd(item);
    }
  }

  return chosen;
}

export function createQuestion(
  target: PhonemeItem,
  accent: AccentType = "us",
  isRetry = false
): QuizQuestion {
  const distractors = pickUniqueDistractors(target, accent, 3);

  return {
    target,
    options: shuffle([target, ...distractors]),
    isRetry,
  };
}

export function buildQuizQueue(
  mode: QuizMode,
  options?: { groupId?: string; accent?: AccentType }
): QuizQuestion[] {
  const accent = options?.accent ?? "us";
  let pool: PhonemeItem[] = [];

  if (mode === "all") {
    pool = [...PHONEMES_48];
  } else {
    const gid = options?.groupId ?? "monophthongs";
    pool = PHONEMES_48.filter((p) => p.groupId === gid);
  }

  return shuffle(pool).map((item) => createQuestion(item, accent));
}

export function handleAnswerSubmit(params: {
  queue: QuizQuestion[];
  currentIndex: number;
  selectedId: string;
  accent?: AccentType;
}) {
  const { queue, currentIndex, selectedId, accent = "us" } = params;
  const current = queue[currentIndex]!;
  const isCorrect = selectedId === current.target.id;

  const nextQueue = [...queue];

  if (!isCorrect && !current.isRetry) {
    const insertAt = Math.min(currentIndex + 3, nextQueue.length);
    nextQueue.splice(insertAt, 0, createQuestion(current.target, accent, true));
  }

  return {
    isCorrect,
    nextQueue,
  };
}

export function getPhonemeById(id: string): PhonemeItem | undefined {
  return PHONEME_MAP.get(id);
}
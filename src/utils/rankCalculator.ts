import { normalizeLemma, progressKeyForWord } from "@/core/storage";
import type { WordItem, WordProgress } from "@/core/types";

/**
 * 段位与全局词汇资产计算（纯函数模块）：
 * - 段位阈值 / 星级规则
 * - 跨词库按词目（lemma）去重汇总已掌握词汇
 * - 各词库覆盖率统计
 */

export interface RankTier {
  id: string;
  name: string;
  /** 含下限 */
  min: number;
  /** 不含上限；null 表示无上限 */
  max: number | null;
}

export const STAR_STEP = 10;

export const RANK_TIERS: readonly RankTier[] = [
  { id: "bronze", name: "倔强青铜", min: 0, max: 100 },
  { id: "silver", name: "秩序白银", min: 100, max: 300 },
  { id: "gold", name: "荣耀黄金", min: 300, max: 600 },
  { id: "platinum", name: "尊贵铂金", min: 600, max: 1200 },
  { id: "diamond", name: "永恒钻石", min: 1200, max: 2500 },
  { id: "starlight", name: "至尊星耀", min: 2500, max: 4500 },
  { id: "king", name: "最强王者", min: 4500, max: null },
];

export interface RankState {
  total: number;
  tier: RankTier;
  nextTier: RankTier | null;
  /** 当前段位内已点亮星数 */
  stars: number;
  /** 进入当前段位后的净增词数 */
  wordsIntoTier: number;
  /** 距离下一颗星还差的词数（1 ~ 10） */
  wordsToNextStar: number;
  /** 当前星级进度条百分比（0 ~ 100） */
  starProgressPercent: number;
  /** 距离下一段位还差的词数；最高段位为 null */
  wordsToNextTier: number | null;
  isTopTier: boolean;
  /** 形如「倔强青铜 · 6星」 */
  label: string;
}

function normalizeCount(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

export function getRankTier(total: number): RankTier {
  const count = normalizeCount(total);
  for (const tier of RANK_TIERS) {
    if (count >= tier.min && (tier.max === null || count < tier.max)) {
      return tier;
    }
  }
  return RANK_TIERS[RANK_TIERS.length - 1];
}

export function calcRankState(total: number): RankState {
  const count = normalizeCount(total);
  const tier = getRankTier(count);
  const tierIndex = RANK_TIERS.findIndex((item) => item.id === tier.id);
  const nextTier =
    tierIndex >= 0 && tierIndex < RANK_TIERS.length - 1
      ? RANK_TIERS[tierIndex + 1]
      : null;
  const wordsIntoTier = count - tier.min;
  const starRemainder = wordsIntoTier % STAR_STEP;
  const stars = Math.floor(wordsIntoTier / STAR_STEP);
  return {
    total: count,
    tier,
    nextTier,
    stars,
    wordsIntoTier,
    wordsToNextStar: STAR_STEP - starRemainder,
    starProgressPercent: (starRemainder / STAR_STEP) * 100,
    wordsToNextTier: nextTier ? Math.max(0, nextTier.min - count) : null,
    isTopTier: nextTier === null,
    label: `${tier.name} · ${stars}星`,
  };
}

export interface DeckWordSource {
  deckId: string;
  name: string;
  words: readonly WordItem[];
}

export interface DeckCoverageStat {
  deckId: string;
  name: string;
  mastered: number;
  total: number;
  percent: number;
}

export interface VocabularyOverview {
  /** 跨词库按词目去重后的"验收掌握"独立词数（不含左滑手动标记，段位信用口径） */
  globalMastered: number;
  /** 跨词库去重后的扫读手动标记词数（仅展示，不进段位/榜单） */
  globalManual: number;
  coverage: DeckCoverageStat[];
}

/** 词包内部序号 ID（如 c100_0001 / c4_0001），不是词目 */
const INTERNAL_WORD_ID_RE = /^c\d+f?_\d+$/i;

function buildProgressLookup(
  progress: readonly WordProgress[]
): Map<string, WordProgress> {
  const map = new Map<string, WordProgress>();
  for (const entry of progress) {
    if (!map.has(entry.wordId)) {
      map.set(entry.wordId, entry);
    }
  }
  return map;
}

/** 与 DeckPickerSheet 一致：先按 lemma/word 词目键查找，再回退 word.id */
function findMasteredEntry(
  lookup: Map<string, WordProgress>,
  word: Pick<WordItem, "id" | "word" | "lemma">
): WordProgress | null {
  const entry = lookup.get(progressKeyForWord(word)) ?? lookup.get(word.id);
  return entry && entry.pool === 1 ? entry : null;
}

export function computeVocabularyOverview(
  progress: readonly WordProgress[],
  decks: readonly DeckWordSource[]
): VocabularyOverview {
  const lookup = buildProgressLookup(progress);
  const masteredLemmas = new Set<string>();
  const manualLemmas = new Set<string>();
  const matchedProgressIds = new Set<string>();

  const coverage = decks.map((deck) => {
    let mastered = 0;
    for (const word of deck.words) {
      const entry = findMasteredEntry(lookup, word);
      if (!entry) {
        continue;
      }
      mastered += 1;
      matchedProgressIds.add(entry.wordId);
      // 段位/资产只计验收掌握；扫读标记单独计数展示
      if (entry.isMasteredManual === true) {
        manualLemmas.add(progressKeyForWord(word));
      } else {
        masteredLemmas.add(progressKeyForWord(word));
      }
    }
    const total = deck.words.length;
    return {
      deckId: deck.deckId,
      name: deck.name,
      mastered,
      total,
      percent: total > 0 ? Math.min(100, (mastered / total) * 100) : 0,
    };
  });

  // 已掌握但未命中任何已加载词库的进度：仅当键本身是词目时计入
  for (const entry of progress) {
    if (entry.pool !== 1 || matchedProgressIds.has(entry.wordId)) {
      continue;
    }
    if (INTERNAL_WORD_ID_RE.test(entry.wordId)) {
      continue;
    }
    const lemma = normalizeLemma(entry.wordId);
    if (entry.isMasteredManual === true) {
      manualLemmas.add(lemma);
    } else {
      masteredLemmas.add(lemma);
    }
  }

  return {
    globalMastered: masteredLemmas.size,
    globalManual: manualLemmas.size,
    coverage,
  };
}

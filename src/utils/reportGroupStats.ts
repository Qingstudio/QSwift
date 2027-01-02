import { getEffectivePool, getEffectiveValidHits, getProgressEntry } from "@/core/progress";
import type { WordProgress } from "@/core/types";

/** 战报三桶：互斥，之和 = 本组词数 */
export type GroupMasteryBucket = "mastered" | "consolidate" | "fresh";

export type ReportListSlice =
  | "group_all"
  | "group_mastered"
  | "group_consolidate"
  | "group_fresh"
  | "group_starred"
  | "deck_all_sorted";

export function classifyGroupWord(
  progress: WordProgress[],
  wordId: string
): GroupMasteryBucket {
  const pool = getEffectivePool(progress, wordId);
  const validHits = getEffectiveValidHits(progress, wordId);
  if (pool === 1) {
    return "mastered";
  }
  if (pool === 2 && validHits === 1) {
    return "consolidate";
  }
  return "fresh";
}

export interface GroupReportStats {
  groupTotal: number;
  masteredCount: number;
  consolidateCount: number;
  freshCount: number;
  starredInGroupCount: number;
  /** 本组内、且在本轮验收中突破 2/2 的词数 */
  promoInGroupCount: number;
}

export function computeGroupReportStats(params: {
  progress: WordProgress[];
  groupWordIds: readonly string[];
  promoWordIds?: ReadonlySet<string>;
}): GroupReportStats {
  const { progress, groupWordIds, promoWordIds } = params;
  let masteredCount = 0;
  let consolidateCount = 0;
  let freshCount = 0;
  let starredInGroupCount = 0;
  let promoInGroupCount = 0;

  for (const wordId of groupWordIds) {
    const bucket = classifyGroupWord(progress, wordId);
    if (bucket === "mastered") {
      masteredCount += 1;
      if (promoWordIds?.has(wordId)) {
        promoInGroupCount += 1;
      }
    } else if (bucket === "consolidate") {
      consolidateCount += 1;
    } else {
      freshCount += 1;
    }
    if (getProgressEntry(progress, wordId)?.isStarred) {
      starredInGroupCount += 1;
    }
  }

  return {
    groupTotal: groupWordIds.length,
    masteredCount,
    consolidateCount,
    freshCount,
    starredInGroupCount,
    promoInGroupCount,
  };
}

export function filterGroupWordIdsBySlice(
  progress: WordProgress[],
  groupWordIds: readonly string[],
  slice: ReportListSlice
): string[] {
  switch (slice) {
    case "group_all":
      return [...groupWordIds];
    case "group_mastered":
      return groupWordIds.filter(
        (id) => classifyGroupWord(progress, id) === "mastered"
      );
    case "group_consolidate":
      return groupWordIds.filter(
        (id) => classifyGroupWord(progress, id) === "consolidate"
      );
    case "group_fresh":
      return groupWordIds.filter((id) => classifyGroupWord(progress, id) === "fresh");
    case "group_starred":
      return groupWordIds.filter(
        (id) => getProgressEntry(progress, id)?.isStarred
      );
    default:
      return [...groupWordIds];
  }
}

const BUCKET_SORT_RANK: Record<GroupMasteryBucket, number> = {
  mastered: 0,
  consolidate: 1,
  fresh: 2,
};

function progressSortKey(progress: WordProgress[], wordId: string): number {
  return getProgressEntry(progress, wordId)?.updatedAt ?? 0;
}

/** 总词库列表：已入库 → 跨轮巩固 → 未掌握；已入库组内按最近进展时间倒序 */
export function sortDeckWordIdsByMastery(
  progress: WordProgress[],
  deckWordIds: readonly string[]
): string[] {
  return deckWordIds
    .map((id, index) => ({ id, index }))
    .sort((a, b) => {
      const ba = classifyGroupWord(progress, a.id);
      const bb = classifyGroupWord(progress, b.id);
      const ra = BUCKET_SORT_RANK[ba];
      const rb = BUCKET_SORT_RANK[bb];
      if (ra !== rb) {
        return ra - rb;
      }
      if (ba === "mastered" && bb === "mastered") {
        return progressSortKey(progress, b.id) - progressSortKey(progress, a.id);
      }
      return a.index - b.index;
    })
    .map((x) => x.id);
}

/** 战报钻取列表：在切片内按「刚发生变化优先」重排 */
export function sortReportSliceWordIds(
  progress: WordProgress[],
  wordIds: readonly string[],
  slice: ReportListSlice
): string[] {
  const ids = [...wordIds];
  if (slice === "deck_all_sorted") {
    return sortDeckWordIdsByMastery(progress, ids);
  }
  if (slice === "group_mastered") {
    return ids.sort(
      (a, b) => progressSortKey(progress, b) - progressSortKey(progress, a)
    );
  }
  if (slice === "group_consolidate" || slice === "group_fresh") {
    return ids.sort((a, b) => {
      const ea = getProgressEntry(progress, a);
      const eb = getProgressEntry(progress, b);
      const ta = ea?.lastValidHitAt || ea?.updatedAt || 0;
      const tb = eb?.lastValidHitAt || eb?.updatedAt || 0;
      return tb - ta;
    });
  }
  return ids;
}

export function reportListTopRightLabel(
  slice: ReportListSlice,
  wordCount: number,
  deckMastered?: { mastered: number; total: number }
): string {
  const n = `${wordCount} 词`;
  switch (slice) {
    case "group_mastered":
      return `本组已掌握 · ${n}`;
    case "group_consolidate":
      return `跨轮巩固 · ${n}`;
    case "group_fresh":
      return `仍需初记 · ${n}`;
    case "group_starred":
      return `重点攻坚 · ${n}`;
    case "group_all":
      return `本组全部 · ${n}`;
    case "deck_all_sorted":
      if (deckMastered) {
        return `总词库 · 已掌握 ${deckMastered.mastered}/${deckMastered.total}`;
      }
      return `总词库 · ${n}`;
    default:
      return n;
  }
}

/** 战报钻取列表：可针对切片发起补测 */
export function isReportRemedialSlice(slice: ReportListSlice | undefined): boolean {
  return (
    slice === "group_consolidate" ||
    slice === "group_fresh" ||
    slice === "group_starred"
  );
}
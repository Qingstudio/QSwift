import type { WordProgress } from "@/core/types";

/** 当前词书范围内的真实掌握量（pool===1，C04/C05；含列表左滑手动标记） */
export function countMasteredInDeck(
  progress: WordProgress[],
  deckWordIds: ReadonlySet<string>
): number {
  return progress.filter((p) => p.pool === 1 && deckWordIds.has(p.wordId)).length;
}

/**
 * 验收掌握量：pool===1 且非列表左滑手动标记（isMasteredManual!==true）。
 * 里程碑、段位等"信用口径"只计经过验收/间隔重复确认的词。
 */
export function countVerifiedMasteredInDeck(
  progress: WordProgress[],
  deckWordIds: ReadonlySet<string>
): number {
  return progress.filter(
    (p) => p.pool === 1 && p.isMasteredManual !== true && deckWordIds.has(p.wordId)
  ).length;
}

/** 扫读手动标记掌握量：列表左滑直接掌握、尚未经 4 选 1 验收的词 */
export function countManualMasteredInDeck(
  progress: WordProgress[],
  deckWordIds: ReadonlySet<string>
): number {
  return progress.filter(
    (p) => p.pool === 1 && p.isMasteredManual === true && deckWordIds.has(p.wordId)
  ).length;
}

export function milestoneGoal(mastered: number, deckTotal?: number): number {
  let goal: number;
  if (deckTotal != null && mastered >= deckTotal) {
    goal = deckTotal;
  } else if (mastered < 100) {
    goal = 100;
  } else {
    goal = (Math.floor(mastered / 100) + 1) * 100;
  }
  if (deckTotal != null && goal > deckTotal) {
    return deckTotal;
  }
  return goal;
}

/** 目标量四等分刻度（0 / 1/4 / 2/4 / 3/4 / 目标），与进度条一一对应 */
export function milestoneTicks(mastered: number): number[] {
  const goal = milestoneGoal(mastered);
  const quarter = goal / 4;
  return [0, quarter, quarter * 2, quarter * 3, goal];
}

export function milestoneBarPercent(mastered: number, goal: number): number {
  return Math.min(100, (mastered / goal) * 100);
}

/** 学习主卡片进度条：按当前词库实际词量动态计算，封顶 100 */
export function deckProgressPercent(mastered: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, (mastered / total) * 100));
}

/** 学习主卡片五分位刻度：0 / 25% / 50% / 75% / 实际词量 */
export function deckProgressTicks(total: number): number[] {
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.round(total) : 0;
  return [
    0,
    Math.round(safeTotal * 0.25),
    Math.round(safeTotal * 0.5),
    Math.round(safeTotal * 0.75),
    safeTotal,
  ];
}

export function milestoneBannerText(mastered: number): string | null {
  if (mastered < 100) {
    return null;
  }
  const node = Math.floor(mastered / 100) * 100;
  return `★ 已点亮 ${node} 词里程碑节点！`;
}

/** 本轮掌握量跨过 100/200/300… 时结算顶栏提示（P08 / SPEC §3.4） */
export function summaryMilestoneBannerText(
  masteredBefore: number,
  masteredAfter: number
): string | null {
  if (masteredAfter < 100) {
    return null;
  }
  const node = Math.floor(masteredAfter / 100) * 100;
  if (masteredBefore < node && masteredAfter >= node) {
    return `★ 已突破 ${node} 词里程碑节点！`;
  }
  return null;
}
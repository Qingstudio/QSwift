import type { WordProgress } from "@/core/types";

/** 当前词书范围内的真实掌握量（pool===1，C04/C05） */
export function countMasteredInDeck(
  progress: WordProgress[],
  deckWordIds: ReadonlySet<string>
): number {
  return progress.filter((p) => p.pool === 1 && deckWordIds.has(p.wordId)).length;
}

export function milestoneGoal(mastered: number): number {
  if (mastered < 100) {
    return 100;
  }
  return (Math.floor(mastered / 100) + 1) * 100;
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
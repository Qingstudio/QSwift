import type { QuizAnswerResult } from "@/core/types";

export function buildHitMetaText(
  result: QuizAnswerResult,
  opts: {
    isRetest: boolean;
    starRequeue: boolean;
    masteredTotal: number;
  }
): string {
  if (opts.starRequeue) {
    return "★ 重点词 · 本轮稍后巩固";
  }
  if (result.isCooldownBlocked) {
    return "30分钟冷却中 · 暂不计次";
  }
  if (result.isCorrect && result.isFastValid) {
    if (result.newPool === 1 && result.newValidHits === 2) {
      return `有效命中 2/2 · 已掌握 (${opts.masteredTotal})`;
    }
    if (result.newValidHits === 1 && result.newPool === 2) {
      return "有效命中 1/2 · 留待巩固";
    }
    if (result.newPool === 1) {
      return "有效命中 · 保级通过";
    }
  }
  if (result.isCorrect) {
    return opts.isRetest ? "重测通过 · 留待巩固" : "提取偏慢 · 留待巩固";
  }
  return "留待末尾重测";
}

/** 答错 / 看提示后的右侧元信息（与进度判定解耦，仅展示） */
export function buildMissMetaText(isGiveUp: boolean): string {
  return isGiveUp ? "已揭示正确义项" : "本轮稍后巩固";
}

export function buildSpeedMetaText(result: QuizAnswerResult, isRetest: boolean): string {
  if (result.isCorrect && result.isFastValid) {
    return "反应迅速";
  }
  if (result.isCorrect) {
    return isRetest ? "重测通过 · 留待巩固" : "提取偏慢 · 留待巩固";
  }
  return buildMissMetaText(false);
}
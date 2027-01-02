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

export interface WordStageFeedbackInput {
  result: QuizAnswerResult;
  isRetest: boolean;
  usedHint: boolean;
  isGiveUp: boolean;
  requeueScheduled: boolean;
  isStarred: boolean;
}

/** 单词区一行短反馈（不重复判分） */
export function buildWordStageFeedbackLine(input: WordStageFeedbackInput): string {
  const { result, isRetest, usedHint, isGiveUp, requeueScheduled, isStarred } =
    input;
  if (!result.isCorrect) {
    if (isGiveUp) {
      return "已用提示 · 本次不计";
    }
    return requeueScheduled ? "答错 · 已安排复测" : "答错 · 本轮稍后巩固";
  }
  if (usedHint) {
    return "已用提示 · 本次不计";
  }
  if (result.isCooldownBlocked) {
    return "冷却中 · 本次不计";
  }
  if (result.justGraduated) {
    return "答对 · 请拼写确认掌握";
  }
  if (isRetest && result.isFastValid) {
    return "复测通过";
  }
  if (result.isFastValid && result.newValidHits === 2 && result.newPool === 1) {
    return isStarred ? "答对 · 已掌握 ★" : "答对 · 已掌握 · 2/2";
  }
  if (result.isFastValid && result.newValidHits === 1 && result.newPool === 2) {
    return "答对 · 1/2，30 分钟后再测";
  }
  if (result.softBumpedToPool2) {
    return "慢答对 ×2 · 已进 1/2 巩固";
  }
  if (result.isCorrect && !result.isFastValid) {
    return isRetest ? "复测偏慢 · 留待巩固" : "答对偏慢 · 累计强化中";
  }
  if (result.newPool === 1) {
    return "抽查通过";
  }
  return "答对";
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
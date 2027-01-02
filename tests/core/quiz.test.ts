import { describe, expect, it } from "vitest";
import { COOLDOWN_MS } from "../../src/core/constants";
import {
  applyForgotRollback,
  judgeAnswer,
  makeProgressSnapshot,
  resetProgressToFresh,
} from "../../src/core/quiz";
import { makeWord, progressEntry } from "./helpers";

const NOW = 2_000_000_000;
const DEVICE = "device-quiz";

describe("judgeAnswer", () => {
  const word = makeWord("w001", "alpha");

  it("0→1 有效命中写入 lastValidHitAt", () => {
    const { result, progress } = judgeAnswer({
      word,
      progress: null,
      isCorrect: true,
      elapsedMs: 1000,
      usedIpaHint: false,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(result.isFastValid).toBe(true);
    expect(result.newValidHits).toBe(1);
    expect(result.newPool).toBe(2);
    expect(progress.lastValidHitAt).toBe(NOW);
  });

  it("1→2 未满 30 分钟：冷却拦截，validHits 仍为 1", () => {
    const before = progressEntry("w001", {
      pool: 2,
      validHits: 1,
      lastValidHitAt: NOW - 5 * 60 * 1000,
    });
    const { result } = judgeAnswer({
      word,
      progress: before,
      isCorrect: true,
      elapsedMs: 1000,
      usedIpaHint: false,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(result.isCooldownBlocked).toBe(true);
    expect(result.newValidHits).toBe(1);
    expect(result.promotedToPool1).toBe(false);
  });

  it("1→2 满 30 分钟：晋升 Pool 1", () => {
    const hitAt = NOW - COOLDOWN_MS;
    const before = progressEntry("w001", {
      pool: 2,
      validHits: 1,
      lastValidHitAt: hitAt,
    });
    const { result } = judgeAnswer({
      word,
      progress: before,
      isCorrect: true,
      elapsedMs: 1000,
      usedIpaHint: false,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(result.isFastValid).toBe(true);
    expect(result.justGraduated).toBe(true);
    expect(result.promotedToPool1).toBe(false);
    expect(result.newPool).toBe(2);
    expect(result.newValidHits).toBe(2);
  });

  it("重测豁免冷却：1/2 的词在冷却期内重测答对即晋升 2/2", () => {
    const withinCooldown = NOW - COOLDOWN_MS / 2;
    const before = progressEntry("w001", {
      pool: 2,
      validHits: 1,
      lastValidHitAt: withinCooldown,
    });
    const { result, progress } = judgeAnswer({
      word,
      progress: before,
      isCorrect: true,
      elapsedMs: 5000,
      usedIpaHint: false,
      isRetest: true,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(result.isCooldownBlocked).toBe(false);
    expect(result.isFastValid).toBe(true);
    expect(result.promotedToPool1).toBe(true);
    expect(result.newPool).toBe(1);
    expect(result.newValidHits).toBe(2);
    expect(progress.pool).toBe(1);
  });

  it("重测中使用提示答对：不晋升，保留 1/2 等待无提示验证", () => {
    const withinCooldown = NOW - COOLDOWN_MS / 2;
    const before = progressEntry("w001", {
      pool: 2,
      validHits: 1,
      lastValidHitAt: withinCooldown,
    });
    const { result, progress } = judgeAnswer({
      word,
      progress: before,
      isCorrect: true,
      elapsedMs: 5000,
      usedIpaHint: true,
      isRetest: true,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(result.promotedToPool1).toBe(false);
    expect(result.isFastValid).toBe(false);
    expect(result.newPool).toBe(2);
    expect(result.newValidHits).toBe(1);
    expect(progress.pool).toBe(2);
    expect(progress.validHits).toBe(1);
  });

  it("Pool 1 答错降级：作废旧长期复习 stage/dueAt", () => {
    const before = progressEntry("w001", {
      pool: 1,
      validHits: 2,
      lastValidHitAt: NOW - 10 * 24 * 60 * 60 * 1000,
      longReviewStage: 5,
      longReviewDueAt: NOW + 3 * 24 * 60 * 60 * 1000,
    });
    const { progress } = judgeAnswer({
      word,
      progress: before,
      isCorrect: false,
      elapsedMs: 2000,
      usedIpaHint: false,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(progress.pool).toBe(2);
    expect(progress.longReviewStage).toBeUndefined();
    expect(progress.longReviewDueAt).toBeUndefined();
  });

  it("不认识 hardReset：回归 Pool 3 / 0/2", () => {
    const before = progressEntry("w001", {
      pool: 2,
      validHits: 1,
      lastValidHitAt: 999,
    });
    const { result, progress } = judgeAnswer({
      word,
      progress: before,
      isCorrect: false,
      elapsedMs: 2000,
      usedIpaHint: false,
      hardResetOnMiss: true,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(result.requeueInSession).toBe(true);
    expect(progress.pool).toBe(3);
    expect(progress.validHits).toBe(0);
    expect(progress.lastValidHitAt).toBe(0);
  });

  it("Pool 1 答错降级：刷新 lastValidHitAt，30 分钟内答对被冷却拦截", () => {
    const promotedAt = NOW - 10 * 24 * 60 * 60 * 1000; // 10 天前晋升 2/2
    const before = progressEntry("w001", {
      pool: 1,
      validHits: 2,
      lastValidHitAt: promotedAt,
    });
    // 第一次答错：降级 Pool 2，lastValidHitAt 重置为 now
    const demoted = judgeAnswer({
      word,
      progress: before,
      isCorrect: false,
      elapsedMs: 2000,
      usedIpaHint: false,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(demoted.progress.pool).toBe(2);
    expect(demoted.progress.validHits).toBe(1);
    expect(demoted.progress.lastValidHitAt).toBe(NOW);
    // 30 分钟内再答对：必须被冷却拦截，不得当场重新晋升
    const reanswered = judgeAnswer({
      word,
      progress: demoted.progress,
      isCorrect: true,
      elapsedMs: 1000,
      usedIpaHint: false,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW + 5 * 60 * 1000,
      deviceId: DEVICE,
    });
    expect(reanswered.result.isCooldownBlocked).toBe(true);
    expect(reanswered.result.promotedToPool1).toBe(false);
    // 满 30 分钟后答对：正常晋升
    const promotedAgain = judgeAnswer({
      word,
      progress: demoted.progress,
      isCorrect: true,
      elapsedMs: 1000,
      usedIpaHint: false,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW + COOLDOWN_MS,
      deviceId: DEVICE,
    });
    expect(promotedAgain.result.isFastValid).toBe(true);
    expect(promotedAgain.result.justGraduated).toBe(true);
    expect(promotedAgain.result.promotedToPool1).toBe(false);
  });

  it("resetProgressToFresh 清零掌握度", () => {
    const fresh = resetProgressToFresh({
      wordId: "w001",
      progress: progressEntry("w001", {
        pool: 1,
        validHits: 2,
        lastValidHitAt: 50,
        isStarred: true,
      }),
      isStarred: true,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(fresh.pool).toBe(3);
    expect(fresh.validHits).toBe(0);
    expect(fresh.isStarred).toBe(true);
    expect(fresh.isMasteredManual).toBe(false);
  });

  it("记错了回滚 lastValidHitAt 为命中前值", () => {
    const snapshot = makeProgressSnapshot(
      progressEntry("w001", {
        pool: 2,
        validHits: 0,
        lastValidHitAt: 123,
      })
    );
    const afterHit = progressEntry("w001", {
      pool: 2,
      validHits: 1,
      lastValidHitAt: NOW,
    });
    const rolled = applyForgotRollback(afterHit, snapshot);
    expect(rolled.validHits).toBe(0);
    expect(rolled.lastValidHitAt).toBe(123);
  });

  it("慢答对第 1 次：仅累计 softCorrectCount，进度不变", () => {
    const before = progressEntry("w001", {
      pool: 3,
      validHits: 0,
      lastValidHitAt: 0,
    });
    const { result, progress } = judgeAnswer({
      word,
      progress: before,
      isCorrect: true,
      elapsedMs: 9999,
      usedIpaHint: false,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(result.isFastValid).toBe(false);
    expect(result.softBumpedToPool2).toBe(false);
    expect(result.newValidHits).toBe(0);
    expect(result.newPool).toBe(3);
    expect(progress.softCorrectCount).toBe(1);
  });

  it("慢答对第 2 次：升 0/2 → 1/2（pool 2），softCorrectCount 清零", () => {
    const before = progressEntry("w001", {
      pool: 3,
      validHits: 0,
      lastValidHitAt: 0,
      softCorrectCount: 1,
    });
    const { result, progress } = judgeAnswer({
      word,
      progress: before,
      isCorrect: true,
      elapsedMs: 9999,
      usedIpaHint: false,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(result.isFastValid).toBe(false);
    expect(result.softBumpedToPool2).toBe(true);
    expect(result.newValidHits).toBe(1);
    expect(result.newPool).toBe(2);
    expect(progress.lastValidHitAt).toBe(NOW);
    expect(progress.softCorrectCount).toBe(0);
  });

  it("硬重置（不认识）清空 softCorrectCount", () => {
    const before = progressEntry("w001", {
      pool: 3,
      validHits: 0,
      lastValidHitAt: 0,
      softCorrectCount: 1,
    });
    const { progress } = judgeAnswer({
      word,
      progress: before,
      isCorrect: false,
      elapsedMs: 2000,
      usedIpaHint: false,
      hardResetOnMiss: true,
      isRetest: false,
      isStarred: false,
      starredCorrectCountInSession: 0,
      now: NOW,
      deviceId: DEVICE,
    });
    expect(progress.softCorrectCount).toBe(0);
    expect(progress.validHits).toBe(0);
  });
});
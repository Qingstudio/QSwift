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
    expect(result.promotedToPool1).toBe(true);
    expect(result.newPool).toBe(1);
    expect(result.newValidHits).toBe(2);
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
});
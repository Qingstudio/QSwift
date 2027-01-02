import { describe, expect, it } from "vitest";
import { COOLDOWN_MS } from "../../src/core/constants";
import { pickReplenishWord, scheduleGroup } from "../../src/core/scheduler";
import { makeWords, progressEntry } from "./helpers";

const NOW = 1_000_000_000;

describe("scheduleGroup", () => {
  it("新用户 100 词全 Pool 3 时，10 词组全部来自 Pool 3", () => {
    const words = makeWords(100);
    const result = scheduleGroup({
      words,
      progress: [],
      mode: "all",
      groupSize: 10,
      now: NOW,
    });
    expect(result.wordIds).toHaveLength(10);
    for (const id of result.wordIds) {
      expect(result.readyCounts.pool3).toBe(100);
    }
  });

  it("默认配比下 Pool 2 全冷却时不抽冷却词，由 Pool 3/1 回填", () => {
    const words = makeWords(5);
    const progress = [
      progressEntry("w000", {
        pool: 2,
        validHits: 1,
        lastValidHitAt: NOW - 5 * 60 * 1000,
      }),
      progressEntry("w001", {
        pool: 2,
        validHits: 1,
        lastValidHitAt: NOW - 10 * 60 * 1000,
      }),
    ];
    const result = scheduleGroup({
      words,
      progress,
      mode: "all",
      groupSize: 10,
      now: NOW,
    });
    expect(result.wordIds).not.toContain("w000");
    expect(result.wordIds).not.toContain("w001");
    expect(result.readyCounts.pool2).toBe(0);
    expect(result.readyCounts.pool2Cooldown).toBe(2);
  });

  it("专项 Pool 2 全冷却给出 warning 且仍可返回冷却词", () => {
    const words = makeWords(3);
    const progress = words.map((w) =>
      progressEntry(w.id, {
        pool: 2,
        validHits: 1,
        lastValidHitAt: NOW - 60 * 1000,
      })
    );
    const result = scheduleGroup({
      words,
      progress,
      mode: "pool2",
      groupSize: 10,
      now: NOW,
    });
    expect(result.warning).toBe("当前全部待加强词均在 30 分钟冷却中");
    expect(result.wordIds.length).toBe(3);
  });

  it("待加强专项优先到期词，不误抽全冷却组", () => {
    const words = makeWords(20);
    const progress = words.map((w, i) =>
      progressEntry(w.id, {
        pool: 2,
        validHits: 1,
        lastValidHitAt:
          i < 10 ? NOW - 5 * 60 * 1000 : NOW - 40 * 60 * 1000,
      })
    );
    const result = scheduleGroup({
      words,
      progress,
      mode: "pool2",
      groupSize: 10,
      now: NOW,
    });
    for (const id of result.wordIds) {
      expect(Number(id.replace("w", ""))).toBeGreaterThanOrEqual(10);
    }
    expect(result.practiceOnlyCooldown).toBeFalsy();
  });

  it("连续两组在候选充足时不完全相同", () => {
    const words = makeWords(100);
    const first = scheduleGroup({
      words,
      progress: [],
      mode: "all",
      groupSize: 10,
      now: NOW,
    });
    const second = scheduleGroup({
      words,
      progress: [],
      mode: "all",
      groupSize: 10,
      now: NOW,
      rotateExcludeWordIds: first.wordIds,
    });
    expect(second.wordIds).toHaveLength(10);
    expect(second.wordIds.sort().join()).not.toBe(first.wordIds.sort().join());
  });

  it("Pool 1 保级抽检优先抽取 lastValidHitAt 最久未复习的词", () => {
    const words = makeWords(4);
    const progress = [
      progressEntry("w000", { pool: 1, validHits: 2, lastValidHitAt: NOW - 1 * 86400_000 }),
      progressEntry("w001", { pool: 1, validHits: 2, lastValidHitAt: NOW - 30 * 86400_000 }),
      progressEntry("w002", { pool: 1, validHits: 2, lastValidHitAt: NOW - 10 * 86400_000 }),
      progressEntry("w003", { pool: 1, validHits: 2, lastValidHitAt: NOW - 5 * 86400_000 }),
    ];
    const result = scheduleGroup({
      words,
      progress,
      mode: "pool1",
      groupSize: 10,
      now: NOW,
    });
    expect(result.wordIds).toEqual(["w001", "w002", "w003", "w000"]);
  });

  it("到期积压超过两组时，all 模式向到期 pool1 倾斜（约 70%）", () => {
    const words = makeWords(100);
    const dueIds = new Set(words.slice(0, 40).map((w) => w.id));
    const progress = words
      .filter((w) => dueIds.has(w.id))
      .map((w) =>
        progressEntry(w.id, {
          pool: 1,
          validHits: 2,
          lastValidHitAt: NOW - 40 * 86400_000,
          longReviewStage: 1,
          longReviewDueAt: NOW - 86400_000,
        })
      );
    const result = scheduleGroup({
      words,
      progress,
      mode: "all",
      groupSize: 10,
      now: NOW,
      longReviewExperiment: true,
    });
    expect(result.wordIds).toHaveLength(10);
    const duePicked = result.wordIds.filter((id) => dueIds.has(id)).length;
    // 70% 保级配额 + pool2 空缺不影响 pool1 目标，应抽到 7 个到期词
    expect(duePicked).toBeGreaterThanOrEqual(6);
  });

  it("关闭长期复习时，即使存在到期字段也保持默认 20% pool1 配额", () => {
    const words = makeWords(100);
    const dueIds = new Set(words.slice(0, 40).map((w) => w.id));
    const progress = words
      .filter((w) => dueIds.has(w.id))
      .map((w) =>
        progressEntry(w.id, {
          pool: 1,
          validHits: 2,
          lastValidHitAt: NOW - 40 * 86400_000,
          longReviewStage: 1,
          longReviewDueAt: NOW - 86400_000,
        })
      );
    const result = scheduleGroup({
      words,
      progress,
      mode: "all",
      groupSize: 10,
      now: NOW,
      longReviewExperiment: false,
    });
    expect(result.wordIds).toHaveLength(10);
    const duePicked = result.wordIds.filter((id) => dueIds.has(id)).length;
    expect(duePicked).toBeLessThanOrEqual(3);
  });

  it("pool2 专项补词不补 30 分钟冷却中的词", () => {
    const words = makeWords(3);
    const progress = [
      // w000 在冷却中；w001 可用但已在本组；w002 是陌生词（pool3，pool2 专项不可用）
      progressEntry("w000", {
        pool: 2,
        validHits: 1,
        lastValidHitAt: NOW - 5 * 60 * 1000,
      }),
      progressEntry("w001", {
        pool: 2,
        validHits: 1,
        lastValidHitAt: NOW - 60 * 60 * 1000,
      }),
    ];
    const replenished = pickReplenishWord({
      words,
      progress,
      mode: "pool2",
      now: NOW,
      excludeWordIds: ["w001"],
    });
    expect(replenished).toBeNull();
  });

  it("pool2 专项补词在冷却过后可正常补词", () => {
    const words = makeWords(3);
    const progress = [
      progressEntry("w000", {
        pool: 2,
        validHits: 1,
        lastValidHitAt: NOW - 45 * 60 * 1000,
      }),
    ];
    const replenished = pickReplenishWord({
      words,
      progress,
      mode: "pool2",
      now: NOW,
      excludeWordIds: ["w001"],
    });
    expect(replenished).toBe("w000");
  });
});
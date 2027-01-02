import { describe, expect, it } from "vitest";
import { COOLDOWN_MS } from "../../src/core/constants";
import { scheduleGroup } from "../../src/core/scheduler";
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
});
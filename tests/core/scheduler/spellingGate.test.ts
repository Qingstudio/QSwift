import { describe, expect, it } from "vitest";
import {
  buildSpellingMask,
  settleSpellingGate,
  verifyMaskedFills,
  verifySpellingAnswer,
} from "../../../src/core/scheduler/spellingGate";
import {
  cooldownMsForStep,
  pool2NextDueAt,
  POOL1_SPOT_CHECK_MS,
} from "../../../src/core/scheduler/ladder";
import { progressEntry } from "../helpers";

const NOW = 3_000_000_000;

describe("buildSpellingMask", () => {
  it("短词仅保留首字母", () => {
    const mask = buildSpellingMask("cat");
    expect(mask.normalized).toBe("cat");
    expect(mask.fixedIndices).toEqual([0]);
    expect(mask.masked.map((m) => m.index)).toEqual([1, 2]);
  });

  it("长词保留首尾并挖 2–4 个空", () => {
    const mask = buildSpellingMask("structure");
    expect(mask.fixedIndices).toEqual([0, mask.normalized.length - 1]);
    expect(mask.masked.length).toBeGreaterThanOrEqual(2);
    expect(mask.masked.length).toBeLessThanOrEqual(4);
    const need = new Set(mask.masked.map((m) => m.expected));
  const hintSet = new Set(mask.hintLetters);
    for (const ch of need) {
      expect(hintSet.has(ch)).toBe(true);
    }
  });
});

describe("verifySpellingAnswer", () => {
  it("忽略大小写与首尾空格", () => {
    expect(verifySpellingAnswer("Hello", "  hello  ")).toBe(true);
    expect(verifySpellingAnswer("go", "GO")).toBe(true);
  });
});

describe("settleSpellingGate", () => {
  const base = progressEntry("w1", {
    pool: 2,
    validHits: 2,
    step: 2,
    fastStreak: 2,
    lastValidHitAt: NOW - cooldownMsForStep(2),
  });

  it("通过：落入 Pool 1，step=3，30 天抽检", () => {
    const next = settleSpellingGate(base, "pass", NOW);
    expect(next.pool).toBe(1);
    expect(next.validHits).toBe(2);
    expect(next.step).toBe(3);
    expect(next.longReviewDueAt).toBe(NOW + POOL1_SPOT_CHECK_MS);
  });

  it("跳过：SLOW_HIT 保留 Pool 2，fastStreak 清零，0.6 倍间隔", () => {
    const next = settleSpellingGate(base, "skip", NOW);
    expect(next.pool).toBe(2);
    expect(next.validHits).toBe(1);
    expect(next.fastStreak).toBe(0);
    expect(pool2NextDueAt(next)).toBeGreaterThan(NOW);
    expect(pool2NextDueAt(next) - NOW).toBe(
      Math.round(cooldownMsForStep(2, 0.6))
    );
  });

  it("填空校验与整词输入一致", () => {
    const mask = buildSpellingMask("alpha");
    const fills: Record<number, string> = {};
    for (const slot of mask.masked) {
      fills[slot.index] = slot.expected;
    }
    expect(verifyMaskedFills(mask, fills)).toBe(true);
    expect(verifySpellingAnswer("alpha", "alpha")).toBe(true);
  });
});
import { describe, expect, it } from "vitest";
import {
  isRandomAccentEnabled,
  pickRandomAccent,
  resolveCardAccent,
} from "../../src/utils/accentMode";

describe("accentMode / effectiveAccent 决策", () => {
  it("未开启随机口音时严格跟随全局口音", () => {
    const res = resolveCardAccent({
      baseAccent: "uk",
      randomAccent: false,
      cardKey: "w1#1",
      locked: null,
      rng: () => 0.1,
    });
    expect(res.accent).toBe("uk");
    expect(res.lock).toBeNull();
  });

  it("开启随机口音时 50/50 由随机源决定美音/英音", () => {
    expect(pickRandomAccent(() => 0.0)).toBe("uk");
    expect(pickRandomAccent(() => 0.499)).toBe("uk");
    expect(pickRandomAccent(() => 0.5)).toBe("us");
    expect(pickRandomAccent(() => 0.999)).toBe("us");
  });

  it("同一张卡片锁定口音，反复重听不会漂移", () => {
    const first = resolveCardAccent({
      baseAccent: "us",
      randomAccent: true,
      cardKey: "w1#1",
      locked: null,
      rng: () => 0.1,
    });
    expect(first.accent).toBe("uk");
    expect(first.lock).toEqual({ cardKey: "w1#1", accent: "uk" });

    // 即使随机源这次会给出 us，同一 cardKey 仍复用已锁定的 uk
    const replay = resolveCardAccent({
      baseAccent: "us",
      randomAccent: true,
      cardKey: "w1#1",
      locked: first.lock,
      rng: () => 0.9,
    });
    expect(replay.accent).toBe("uk");
    expect(replay.changed).toBe(false);
  });

  it("切换到新一张卡片时重新随机", () => {
    const locked = { cardKey: "w1#1", accent: "uk" as const };
    const next = resolveCardAccent({
      baseAccent: "us",
      randomAccent: true,
      cardKey: "w2#2",
      locked,
      rng: () => 0.9,
    });
    expect(next.accent).toBe("us");
    expect(next.lock).toEqual({ cardKey: "w2#2", accent: "us" });
    expect(next.changed).toBe(true);
  });

  it("关闭随机开关后立刻回落到全局口音并清除锁定", () => {
    const res = resolveCardAccent({
      baseAccent: "us",
      randomAccent: false,
      cardKey: "w2#2",
      locked: { cardKey: "w2#2", accent: "uk" },
    });
    expect(res.accent).toBe("us");
    expect(res.lock).toBeNull();
    expect(res.changed).toBe(true);
  });

  it("旧设置缺失 randomAccent 字段时安全视为关闭", () => {
    expect(isRandomAccentEnabled(undefined)).toBe(false);
    expect(isRandomAccentEnabled({} as never)).toBe(false);
    expect(isRandomAccentEnabled({ randomAccent: false })).toBe(false);
    expect(isRandomAccentEnabled({ randomAccent: true })).toBe(true);
  });
});

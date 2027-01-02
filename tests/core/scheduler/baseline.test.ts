import { describe, expect, it } from "vitest";
import {
  computeDynamicThresholdMs,
  lengthNormalizationFactor,
  normalizeElapsedMs,
  percentile,
  pushNormalizedSample,
} from "../../../src/core/scheduler/baseline";
import { emptyTelemetry } from "../../../src/core/scheduler/types";

describe("baseline", () => {
  it("词长归一化因子以 5 字母为 1.0 并钳制", () => {
    expect(lengthNormalizationFactor("hello")).toBeCloseTo(1, 2);
    expect(lengthNormalizationFactor("a")).toBe(0.88);
    expect(lengthNormalizationFactor("internationalization")).toBe(1.38);
  });

  it("样本不足 15 条时阈值冷启动 3600ms", () => {
    let tel = emptyTelemetry();
    for (let i = 0; i < 14; i += 1) {
      tel = pushNormalizedSample(tel, 3000, "hello");
    }
    expect(computeDynamicThresholdMs(tel, "hello")).toBe(3600);
  });

  it("满 15 条后取 P72 并钳制 [2400, 4800]", () => {
    let tel = emptyTelemetry();
    const samples = [
      500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700,
      1800, 4000,
    ];
    for (const ms of samples) {
      tel = pushNormalizedSample(tel, ms, "hello");
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const p72 = percentile(sorted, 72);
    expect(computeDynamicThresholdMs(tel, "hello")).toBe(
      Math.max(2400, Math.min(4800, p72))
    );
  });

  it("剔除 <=200ms 或 >8500ms 离群样本", () => {
    let tel = emptyTelemetry();
    for (let i = 0; i < 20; i += 1) {
      tel = pushNormalizedSample(tel, 100, "hello");
      tel = pushNormalizedSample(tel, 9000, "hello");
    }
    expect(tel.count).toBe(0);
    expect(computeDynamicThresholdMs(tel, "hello")).toBe(3600);
  });

  it("normalizeElapsedMs 与因子一致", () => {
    const factor = lengthNormalizationFactor("cat");
    expect(normalizeElapsedMs(2700, "cat")).toBeCloseTo(2700 / factor, 5);
  });
});
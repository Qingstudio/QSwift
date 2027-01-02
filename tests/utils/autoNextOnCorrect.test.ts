import { describe, expect, it } from "vitest";
import {
  AUTO_NEXT_ON_CORRECT_OPTIONS,
  cycleAutoNextOnCorrect,
  labelAutoNextOnCorrect,
  normalizeAutoNextOnCorrectMs,
} from "@/utils/autoNextOnCorrect";

describe("autoNextOnCorrect", () => {
  it("normalizes allowed values and defaults", () => {
    expect(normalizeAutoNextOnCorrectMs(undefined)).toBe(1500);
    expect(normalizeAutoNextOnCorrectMs(2000)).toBe(2000);
    expect(normalizeAutoNextOnCorrectMs(999)).toBe(1500);
  });

  it("labels presets", () => {
    expect(labelAutoNextOnCorrect(0)).toBe("关闭");
    expect(labelAutoNextOnCorrect(1000)).toBe("1s");
    expect(labelAutoNextOnCorrect(1500)).toBe("1.5s");
  });

  it("cycles through options", () => {
    expect(cycleAutoNextOnCorrect(3000)).toBe(0);
    expect(AUTO_NEXT_ON_CORRECT_OPTIONS).toContain(cycleAutoNextOnCorrect(1500));
  });
});
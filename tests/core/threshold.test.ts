import { describe, expect, it } from "vitest";
import { calcThresholdMs } from "../../src/core/threshold";

describe("calcThresholdMs", () => {
  it("uses SPEC formula with 5400 cap", () => {
    expect(calcThresholdMs("hello")).toBe(3600);
    expect(calcThresholdMs("beautiful")).toBe(3600 + 4 * 180);
    expect(calcThresholdMs("supercalifragilistic")).toBe(5400);
  });
});
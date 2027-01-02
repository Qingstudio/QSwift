import { describe, expect, it } from "vitest";
import { createQuestion } from "@/core/phonicsQuiz";
import { PHONEMES_48, ipaFor } from "@/data/phonicsData";

describe("phonicsQuiz options", () => {
  it("美式 /ʌ/ 题不出现重复 /ɑː/ 选项", () => {
    const uh = PHONEMES_48.find((p) => p.id === "uh")!;
    const q = createQuestion(uh, "us");
    expect(q.options).toHaveLength(4);
    const labels = q.options.map((o) => ipaFor(o, "us"));
    expect(new Set(labels).size).toBe(4);
    expect(labels.filter((l) => l === "/ɑː/").length).toBeLessThanOrEqual(1);
  });

  it("48 格音标符号在英/美展示下互不重复", () => {
    for (const accent of ["uk", "us"] as const) {
      const labels = PHONEMES_48.map((p) => ipaFor(p, accent));
      expect(labels).toHaveLength(48);
      expect(new Set(labels).size).toBe(48);
    }
  });

  it("48 音标在英/美展示下选项标签均不重复", () => {
    for (const accent of ["uk", "us"] as const) {
      for (const item of PHONEMES_48) {
        const q = createQuestion(item, accent);
        expect(q.options).toHaveLength(4);
        const labels = q.options.map((o) => ipaFor(o, accent));
        expect(new Set(labels).size).toBe(4);
      }
    }
  });
});
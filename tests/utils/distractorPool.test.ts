import { describe, expect, it } from "vitest";
import {
  buildPosDistractorIndex,
  pickDistractors,
} from "../../src/utils/distractorPool";

const word = {
  meaning: "n. 全面的",
  distractors: ["n. 理解的", "n. 复杂的", "n. 大量的"] as [string, string, string],
};

const posIndex = buildPosDistractorIndex([
  { meaning: "n. 全面的" },
  { meaning: "n. 理解的" },
  { meaning: "n. 复杂的" },
  { meaning: "n. 大量的" },
  { meaning: "n. 隐秘的" },
  { meaning: "n. 繁荣的" },
  { meaning: "v. 赞成" },
  { meaning: "adj. 快速的" },
]);

/** 固定序列 rng（值均在 [0,1)），按调用次序依次返回 */
function seqRng(values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe("pickDistractors", () => {
  it("replaceProbability=0 完全沿用烘焙干扰项", () => {
    const result = pickDistractors({ word, posIndex, replaceProbability: 0 });
    expect(result).toEqual(word.distractors);
  });

  it("替换后词性前缀与正解一致且不与正解重复", () => {
    const result = pickDistractors({
      word,
      posIndex,
      replaceProbability: 1,
      rng: seqRng([0.1, 0.5, 0.9]),
    });
    expect(result).toHaveLength(3);
    for (const d of result) {
      expect(d.startsWith("n.")).toBe(true);
      expect(d).not.toBe(word.meaning);
    }
  });

  it("替换恰好 1 个槽位，其余保留烘焙干扰项", () => {
    const result = pickDistractors({
      word,
      posIndex,
      replaceProbability: 1,
      rng: seqRng([0.1, 0.5, 0.9]),
    });
    const kept = result.filter((d) => word.distractors.includes(d));
    expect(kept).toHaveLength(2);
  });

  it("连续多题产生不同组合（防背熟）", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      let call = 0;
      const result = pickDistractors({
        word,
        posIndex,
        replaceProbability: 1,
        rng: () => (call++ === 0 ? 0.1 : call === 2 ? (i % 3) / 3 : (i % 2) / 2),
      });
      seen.add([...result].sort().join("|"));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("posIndex 缺失同词性候选时回退烘焙组合", () => {
    const result = pickDistractors({
      word,
      posIndex: new Map([["v.", ["v. 赞成"]]]),
      replaceProbability: 1,
    });
    expect(result).toEqual(word.distractors);
  });

  it("posIndex 未就绪（空表）时回退烘焙组合", () => {
    const result = pickDistractors({
      word,
      posIndex: new Map(),
      replaceProbability: 1,
    });
    expect(result).toEqual(word.distractors);
  });
});

describe("buildPosDistractorIndex", () => {
  it("按词性前缀分桶且去重", () => {
    const idx = buildPosDistractorIndex([
      { meaning: "n. 全面的" },
      { meaning: "n. 全面的" },
      { meaning: "adj. 快速的" },
      { meaning: "赞成" }, // 无词性前缀：跳过
    ]);
    expect(idx.get("n.")).toEqual(["n. 全面的"]);
    expect(idx.get("adj.")).toEqual(["adj. 快速的"]);
    expect(idx.size).toBe(2);
  });
});

import { describe, expect, it } from "vitest";
import {
  buildMeaningToWordIndex,
  lookupDistractorWord,
  normalizeQuizOptionLayout,
  quizOptionLayoutFromSettings,
  resolveOptionDisplayState,
} from "../../src/utils/quizOptionLayout";
import { createDefaultStorageRoot } from "../../src/core/storage";

describe("quizOptionLayout", () => {
  it("默认纵向列表，仅 grid 切换为四宫格", () => {
    const base = createDefaultStorageRoot("dev", 0);
    expect(quizOptionLayoutFromSettings(undefined)).toBe("list");
    expect(quizOptionLayoutFromSettings(base.settings)).toBe("list");
    expect(normalizeQuizOptionLayout("grid")).toBe("grid");
    expect(
      quizOptionLayoutFromSettings({
        ...base.settings,
        quizOptionLayout: "grid",
      })
    ).toBe("grid");
  });

  it("将选项视觉角色映射为列表/宫格共用展示态", () => {
    expect(resolveOptionDisplayState("default")).toBe("default");
    expect(resolveOptionDisplayState("picked-correct")).toBe("correct");
    expect(resolveOptionDisplayState("reveal-correct")).toBe("correct");
    expect(resolveOptionDisplayState("picked-wrong")).toBe("wrong");
    expect(resolveOptionDisplayState("muted")).toBe("muted");
  });

  it("按释义索引回查干扰项英文原词", () => {
    const index = buildMeaningToWordIndex([
      { word: "government", meaning: "n. 政府；内阁" },
      { word: "social", meaning: "adj. 社会的；群居的" },
    ]);
    expect(lookupDistractorWord("adj. 社会的；群居的", index)).toBe("social");
    expect(lookupDistractorWord("社会的；群居的", index)).toBe("social");
    expect(lookupDistractorWord("adj. 未知的", index)).toBe("");
  });
});

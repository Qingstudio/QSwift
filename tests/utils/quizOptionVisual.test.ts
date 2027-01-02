import { describe, expect, it } from "vitest";
import {
  resolveOptionVisual,
  showsHitSuccessCopy,
} from "../../src/utils/quizOptionVisual";

const opts = [
  { isCorrect: false },
  { isCorrect: true },
  { isCorrect: false },
  { isCorrect: false },
];

describe("resolveOptionVisual", () => {
  it("答对：选中项绿，其余弱化", () => {
    expect(resolveOptionVisual(1, "correct", 1, opts)).toBe("picked-correct");
    expect(resolveOptionVisual(0, "correct", 1, opts)).toBe("muted");
  });

  it("答错：选中红，正确项绿，其余弱化", () => {
    expect(resolveOptionVisual(0, "wrong", 0, opts)).toBe("picked-wrong");
    expect(resolveOptionVisual(1, "wrong", 0, opts)).toBe("reveal-correct");
    expect(resolveOptionVisual(2, "wrong", 0, opts)).toBe("muted");
  });

  it("看提示：仅正确项绿", () => {
    expect(resolveOptionVisual(1, "hinted", null, opts)).toBe("reveal-correct");
    expect(resolveOptionVisual(0, "hinted", null, opts)).toBe("muted");
  });

  it("答错/放弃时不出现命中成功文案判定", () => {
    expect(showsHitSuccessCopy("wrong", ["wrong", "reveal", "muted"])).toBe(
      false
    );
    expect(showsHitSuccessCopy("hinted", ["reveal", "muted"])).toBe(false);
    expect(showsHitSuccessCopy("correct", ["correct", "muted"])).toBe(true);
  });
});
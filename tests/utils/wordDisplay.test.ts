import { describe, expect, it } from "vitest";
import { splitPosAndMeaning } from "../../src/utils/wordDisplay";

describe("splitPosAndMeaning", () => {
  it("拆分常见词性前缀", () => {
    expect(splitPosAndMeaning("n. 系统；体系")).toEqual({
      pos: "n.",
      meaning: "系统；体系",
    });
    expect(splitPosAndMeaning("adj. 有效的")).toEqual({
      pos: "adj.",
      meaning: "有效的",
    });
    expect(splitPosAndMeaning("vt. 影响")).toEqual({
      pos: "vt.",
      meaning: "影响",
    });
    expect(splitPosAndMeaning("n./v. 增加")).toEqual({
      pos: "n./v.",
      meaning: "增加",
    });
  });

  it("无词性前缀时仅返回中文释义", () => {
    expect(splitPosAndMeaning("系统；体系")).toEqual({
      pos: "",
      meaning: "系统；体系",
    });
  });

  it("仅词性无释义时不错误清空内容", () => {
    expect(splitPosAndMeaning("n.")).toEqual({
      pos: "",
      meaning: "n.",
    });
  });
});

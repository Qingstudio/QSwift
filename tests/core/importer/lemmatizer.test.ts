import { describe, expect, it } from "vitest";
import { lemmaCandidates } from "@/core/importer/lemmatizer";

describe("lemmaCandidates", () => {
  it("保留原词并还原不规则过去式", () => {
    const c = lemmaCandidates("went");
    expect(c).toContain("went");
    expect(c).toContain("go");
  });

  it("还原 -ies / -ied 与常见 -ed / -ing", () => {
    expect(lemmaCandidates("studies")).toEqual(expect.arrayContaining(["studies", "study"]));
    expect(lemmaCandidates("carried")).toEqual(expect.arrayContaining(["carried", "carry"]));
    expect(lemmaCandidates("running")).toEqual(expect.arrayContaining(["running", "run"]));
    expect(lemmaCandidates("walked")).toEqual(expect.arrayContaining(["walked", "walk"]));
  });

  it("空输入返回空数组", () => {
    expect(lemmaCandidates("   ")).toEqual([]);
  });
});
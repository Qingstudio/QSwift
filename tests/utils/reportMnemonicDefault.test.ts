import { describe, expect, it } from "vitest";
import { defaultMnemonicOpenForReportSlice } from "@/utils/reportMnemonicDefault";

describe("defaultMnemonicOpenForReportSlice", () => {
  it("所有列表切片默认展示助记", () => {
    expect(defaultMnemonicOpenForReportSlice("group_fresh")).toBe(true);
    expect(defaultMnemonicOpenForReportSlice("group_consolidate")).toBe(true);
    expect(defaultMnemonicOpenForReportSlice("group_starred")).toBe(true);
    expect(defaultMnemonicOpenForReportSlice("group_mastered")).toBe(true);
    expect(defaultMnemonicOpenForReportSlice("group_all")).toBe(true);
    expect(defaultMnemonicOpenForReportSlice(undefined)).toBe(true);
  });
});
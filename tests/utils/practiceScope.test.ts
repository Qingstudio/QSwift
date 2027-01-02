import { describe, expect, it } from "vitest";
import type { PracticeScope } from "@/state/activeGroup";
import {
  nextPracticeBatch,
  practiceBatchButtonLabel,
  remainingPracticeCount,
} from "@/utils/practiceScope";

const scope12: PracticeScope = {
  kind: "browse-filter",
  starredOnly: true,
  query: "",
  statusFilter: "all",
  orderedCandidateIds: Array.from({ length: 12 }, (_, i) => `s${i}`),
  consumedIds: [],
};

describe("practiceScope 12 星标分批", () => {
  it("首组 10，余下 2", () => {
    const batch1 = nextPracticeBatch(scope12, 10);
    expect(batch1).toHaveLength(10);
    expect(batch1[0]).toBe("s0");
    const consumed = [...batch1];
    expect(remainingPracticeCount(scope12, consumed)).toBe(2);
    const batch2 = nextPracticeBatch({ ...scope12, consumedIds: consumed }, 10);
    expect(batch2).toEqual(["s10", "s11"]);
  });

  it("战报按钮文案", () => {
    const label = practiceBatchButtonLabel({
      scope: scope12,
      groupSize: 10,
      extraConsumed: scope12.orderedCandidateIds.slice(0, 10),
    });
    expect(label).toBe("继续星标 2 词 →");
  });
});